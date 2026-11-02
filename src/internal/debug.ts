import type { ComponentBindings, ComponentProps } from "#!";
import type Application from "#/Application";
import { isRef } from "#internal/reactivity";
import { Effect, Signal } from "#reactivity";
import type { ComponentSnapshot, Entity } from "#renderer";
import { ComponentEntity } from "#renderer";
import type { StoreRegistry, StoreSnapshot } from "#store";

// The apps on the page, by mount target.
const APPS = new Map<HTMLElement, ComponentEntity>();

// Each app's stores (C6), by the registry it installed.
const REGISTRIES = new Map<StoreRegistry, Application>();

// The console tools, put on the page as `__MANA__` when an app mounts:
// - `__MANA__.tree()` logs every app's components as a tree, each with its props and state;
// - `__MANA__.inspect(target)` logs and returns the component that rendered an element (a node, `$0` in
//   the browser's devtools, or a selector).
// - `__MANA__.stores()` logs every app's stores, each with its state (private `_` bindings included) and
//   getters, and returns them by name.
// What they log is bound both ways: it follows the page, and `state.email = "…"` on a logged object
// (kept with "Store as global variable", say) or on what inspect() or stores() returns updates the page.
export const DEVTOOLS = {
  get apps() {
    return [...APPS.keys()];
  },
  inspect,
  stores,
  tree,
};

export function registerApp(target: HTMLElement, entity: ComponentEntity) {
  APPS.set(target, entity);
  expose();
}

export function registerStores(registry: StoreRegistry, app: Application) {
  REGISTRIES.set(registry, app);
  expose();
}

export function unregisterApp(target: HTMLElement) {
  APPS.delete(target);
}

function expose() {
  if(!Object.hasOwn(globalThis, "__MANA__"))
    Object.defineProperty(globalThis, "__MANA__", { value: DEVTOOLS, configurable: true });
}

// Logs each app's stores and returns their snapshots by name (when two apps have a store of the same name,
// the first app's is returned; both are logged).
function stores() {
  const found: Record<string, StoreSnapshot> = {};

  for(const [registry, app] of REGISTRIES) {
    console.group("[mana] stores of the app on", app.target ?? "(an app that isn't mounted)");

    for(const instance of registry.built) {
      const snapshot = instance.inspect();

      found[snapshot.id] ??= snapshot;
      console.group(snapshot.id);
      console.log("state", snapshot.state);
      console.log("getters", snapshot.getters);
      console.groupEnd();
    }

    console.groupEnd();
  }

  return found;
}

function tree() {
  for(const [target, entity] of APPS) {
    console.group("[mana] app on", target);
    print(snapshot(entity), true);
    console.groupEnd();
  }
}

function inspect(target: Node | string) {
  const node = typeof target == "string" ? document.querySelector(target) : target;
  let found: ComponentEntity | null = null;

  if(node) {
    for(const entity of APPS.values())
      found = owner(entity, node, null) ?? found;
  }

  if(!found) {
    console.warn(`[mana] No component rendered ${typeof target == "string" ? `"${target}"` : "that node"}.`);

    return null;
  }

  const result = snapshot(found);

  print(result, true);

  return result;
}

// The innermost component whose entities own the node.
function owner(entity: Entity, node: Node, current: ComponentEntity | null): ComponentEntity | null {
  const component = entity instanceof ComponentEntity ? entity : current;
  let found = component && entity.owns(node) ? component : null;

  for(const child of entity.entities)
    found = owner(child, node, component) ?? found;

  return found;
}

function snapshot(component: ComponentEntity): ComponentSnapshot {
  return {
    ...component.inspect(),
    children: nested(component),
  };
}

// The components directly inside an entity, however deep the elements between them.
function nested(entity: Entity): ComponentSnapshot[] {
  return entity.entities.flatMap(child => child instanceof ComponentEntity ? [snapshot(child)] : nested(child));
}

function print(snapshot: ComponentSnapshot, open = false) {
  if(open)
    console.group(`<${snapshot.name}>`);
  else
    console.groupCollapsed(`<${snapshot.name}>`);

  // The views themselves, not copies: they stay current, and writing to them writes the instance.
  console.log("props", snapshot.props);
  console.log("state", snapshot.state);

  for(const child of snapshot.children)
    print(child);

  console.groupEnd();
}

// The console's views of an instance, bound both ways. Each is a proxy over a plain copy that an effect
// keeps up to date, so the console shows the current values (refs unwrapped), and writing a key writes
// the instance (`state.email = "…"` updates the page). A binding that isn't a ref can't be written
// (nothing would notice), and props belong to the parent, except one m-model links (C4).
export function componentViews(bindings: ComponentBindings, props: ComponentProps): Pick<ComponentSnapshot, "props" | "state"> {
  const state: Record<string, unknown> = {};
  const shown: Record<string, unknown> = {};

  new Effect(() => {
    for(const [key, value] of Object.entries(bindings))
      state[key] = isRef(value) ? value.value : value;

    for(const key of Object.keys(props))
      shown[key] = props[key];
  });

  return {
    state: new Proxy(state, {
      set(_target, key, next) {
        const binding = typeof key == "string" && Object.hasOwn(bindings, key) ? bindings[key] : undefined;

        if(binding instanceof Signal)
          binding.value = next;
        else
          console.warn(`[mana] "${String(key)}" isn't a ref, so changing it wouldn't update the page.`);

        return true;
      },
    }),
    props: new Proxy(shown, {
      set(_target, key, next) {
        if(!Reflect.set(props, key, next))
          console.warn(`[mana] "${String(key)}" is a prop: the parent decides it.`);

        return true;
      },
    }),
  };
}
