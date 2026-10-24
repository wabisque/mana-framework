import type { ComponentSnapshot, Entity } from "#renderer";
import { ComponentEntity } from "#renderer";

// The apps on the page, by mount target.
const APPS = new Map<HTMLElement, ComponentEntity>();

// The console tools, put on the page as `__MANA__` when an app mounts:
// - `__MANA__.tree()` logs every app's components as a tree, each with its props and state now;
// - `__MANA__.inspect(target)` logs and returns the component that rendered an element (a node, `$0` in
//   the browser's devtools, or a selector). Its `state` is live: `__MANA__.inspect("h1").state.email =
//   "…"` updates the page, as does setting a ref's `.value` through `bindings`.
export const DEVTOOLS = {
  get apps() {
    return [...APPS.keys()];
  },
  inspect,
  tree,
};

export function registerApp(target: HTMLElement, entity: ComponentEntity) {
  APPS.set(target, entity);

  if(!Object.hasOwn(globalThis, "__MANA__"))
    Object.defineProperty(globalThis, "__MANA__", { value: DEVTOOLS, configurable: true });
}

export function unregisterApp(target: HTMLElement) {
  APPS.delete(target);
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

  // Copies, so the console shows the values as they are now; the snapshot itself stays live.
  console.log("props", { ...snapshot.props });
  console.log("state", { ...snapshot.state });

  for(const child of snapshot.children)
    print(child);

  console.groupEnd();
}
