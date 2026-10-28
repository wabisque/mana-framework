import type Application from "#/Application";
import { isRef } from "#internal/reactivity";
import { untrack } from "#internal/tracking";
import { Scope, Signal } from "#reactivity";
import type { StoreBindings, StoreSetup } from "#store";

// One app's instance of a store (C6). Its setup runs in a scope of its own inside the app's, so it can
// inject what the app provides and use other stores, and its computed values and effects live as long as
// the app. Everything else gets `view`, which reads and writes the current bindings: a ref reads as its
// value and setting it sets the ref; computed values, actions and objects can't be replaced (a reactive
// object's insides can still be changed). How much to hand out is the store's choice: a computed value
// or a readonly() view keeps a piece of state to its own actions.
export default class StoreInstance {
  readonly id;
  readonly view: object;

  private readonly actions;
  private readonly app;
  private bindings: StoreBindings;
  private scope: Scope;
  private readonly setup;
  private readonly version;

  constructor(id: string, setup: StoreSetup<StoreBindings>, app: Application) {
    this.id = id;
    this.actions = new Map<string, (...args: unknown[]) => unknown>();
    this.app = app;
    this.setup = setup;
    this.version = new Signal(0);

    ({ bindings: this.bindings, scope: this.scope } = this.build());

    const reset = () => this.reset();

    this.view = new Proxy({}, {
      get: (_, key) => {
        if(key == "$id")
          return id;

        if(key == "$reset")
          return reset;

        return typeof key == "string" ? this.read(key) : undefined;
      },
      set: (_, key, value) => {
        if(typeof key == "string")
          this.write(key, value);

        return true;
      },
      deleteProperty: (_, key) => {
        console.warn(`[mana] "${String(key)}" can't be deleted from outside the "${id}" store.`);

        return true;
      },
      has: (_, key) => typeof key == "string" && this.owns(key),
      ownKeys: () => {
        this.version.value;

        return Object.keys(this.bindings);
      },
      getOwnPropertyDescriptor: (_, key) => typeof key == "string" && this.owns(key)
        ? { configurable: true, enumerable: true, value: this.read(key), writable: false }
        : undefined,
    });
  }

  // Puts the store back as it started: its scope (with its computed values and effects) is disposed and
  // its setup runs again in a new one. Whatever read the old state reads again, through `version`.
  reset() {
    this.scope.dispose();

    ({ bindings: this.bindings, scope: this.scope } = this.build());

    this.version.value++;
  }

  // Runs setup in a new scope inside the app's, untracked, so building a store inside an effect (a
  // component's first useX()) doesn't make that effect depend on what setup reads.
  private build() {
    const scope = this.app.runWithContext(() => new Scope());
    const bindings: unknown = untrack(() => scope.run(this.setup));

    if(typeof bindings != "object" || bindings == null)
      throw new Error(`The "${this.id}" store's setup must return an object of bindings.`);

    for(const key of Object.keys(bindings)) {
      if(key.startsWith("$"))
        console.warn(`[mana] The "${this.id}" store's "${key}" is hidden: names starting with "$" are Mana's.`);
    }

    return { bindings: { ...bindings }, scope };
  }

  private owns(key: string) {
    this.version.value;

    return !key.startsWith("$") && Object.hasOwn(this.bindings, key);
  }

  // A binding as the outside sees it: an action as a stable function that calls the current one (so one
  // taken out before $reset() still works after), a ref or computed value as its value, and anything else
  // as it is.
  private read(key: string) {
    if(!this.owns(key))
      return undefined;

    const value = this.bindings[key];

    if(typeof value == "function")
      return this.action(key);

    return isRef(value) ? value.value : value;
  }

  // Setting a binding from outside sets its ref. Anything else is the store's own: a computed value can't
  // be set, and replacing an object or an action would leave the store's setup holding the old one.
  private write(key: string, value: unknown) {
    const binding = this.owns(key) ? this.bindings[key] : undefined;

    if(binding instanceof Signal)
      return void (binding.value = value);

    const kind = binding === undefined ? "isn't one of its bindings"
      : isRef(binding) ? "is a computed value"
      : typeof binding == "function" ? "is an action"
      : "isn't a ref (change what's inside it instead)";

    console.warn(`[mana] "${key}" can't be set on the "${this.id}" store: it ${kind}.`);
  }

  private action(key: string) {
    const existing = this.actions.get(key);

    if(existing)
      return existing;

    const action = (...args: unknown[]) => {
      const current = this.bindings[key];

      if(typeof current != "function")
        throw new Error(`"${key}" is no longer an action of the "${this.id}" store.`);

      return Reflect.apply(current, undefined, args);
    };

    this.actions.set(key, action);

    return action;
  }
}
