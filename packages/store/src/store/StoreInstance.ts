import { Effect, Scope, Signal } from "@mana-js/reactivity";
import { isRef, watch } from "@mana-js/reactivity/internal/reactivity";
import { own, untrack } from "@mana-js/reactivity/internal/tracking";
import type { Application, StoreSnapshot } from "@mana-js/runtime";
import { collectHooks } from "@mana-js/runtime/internal/lifecycle";
import { DEVELOPMENT } from "@mana-js/shared/mode";
import { findUnserializable, resolveStorage, restoreBinding } from "#internal/persistence";
import type {
  StoreActionContext,
  StoreBindings,
  StoreOptions,
  StorePersistence,
  StoreSetup,
} from "#store";

// One app's instance of a store (C6). Its setup runs in a scope of its own inside the app's, so it can
// inject what the app provides and use other stores, and its computed values and effects live as long as
// the app. Everything else gets `view`, which reads and writes the current bindings: a ref reads as its
// value and setting it sets the ref; computed values, actions and objects can't be replaced (a reactive
// object's insides can still be changed). How much to hand out is the store's choice: a computed value
// or a readonly() view keeps a piece of state to its own actions, and a binding named with a leading `_`
// is private: hidden from the view, though still part of the state it subscribes to and persists.
export default class StoreInstance {
  readonly id;
  readonly view: object;

  private readonly actions;
  private readonly app;
  private bindings: StoreBindings;
  private readonly listeners;
  private scope: Scope;
  private readonly setup;
  private readonly version;
  private views: StoreSnapshot | null;

  constructor(id: string, setup: StoreSetup<StoreBindings>, app: Application, options: StoreOptions<StoreBindings> = {}) {
    this.id = id;
    this.actions = new Map<string, (...args: unknown[]) => unknown>();
    this.app = app;
    this.listeners = new Set<(context: StoreActionContext) => void>();
    this.setup = setup;
    this.version = new Signal(0);
    this.views = null;

    ({ bindings: this.bindings, scope: this.scope } = this.build());

    if(options.persist)
      this.persist(options.persist === true ? {} : options.persist);

    const api: Readonly<Record<string, unknown>> = {
      $id: id,
      $onAction: (callback: (context: StoreActionContext) => void) => this.onAction(callback),
      $reset: () => this.reset(),
      $subscribe: (callback: (state: Readonly<Record<string, unknown>>) => void) => this.subscribe(callback),
    };

    this.view = new Proxy({}, {
      get: (_, key) => {
        if(typeof key == "string" && Object.hasOwn(api, key))
          return api[key];

        return typeof key == "string" ? this.read(key) : undefined;
      },
      set: (_, key, value) => {
        if(typeof key == "string")
          this.write(key, value);

        return true;
      },
      deleteProperty: (_, key) => {
        if(DEVELOPMENT)
          console.warn(`[mana] "${String(key)}" can't be deleted from outside the "${id}" store.`);

        return true;
      },
      has: (_, key) => typeof key == "string" && this.owns(key),
      ownKeys: () => Object.keys(this.bindings).filter(key => this.owns(key)),
      getOwnPropertyDescriptor: (_, key) => typeof key == "string" && this.owns(key)
        ? { configurable: true, enumerable: true, value: this.read(key), writable: false }
        : undefined,
    });
  }

  // What the console tools show (`__MANA__.stores()`), made the first time it's asked for: plain copies of
  // the state and getters that an effect in the app's scope keeps current (a reset included), behind
  // proxies whose writes go to the store. Unlike useX(), it shows private `_` bindings and lets their refs
  // be set, which is what a console is for.
  inspect(): StoreSnapshot {
    // Only the console tools ask, and they only exist while developing (N4); in production this is all
    // that's left, so what follows, and what it uses, can be dropped.
    if(!DEVELOPMENT)
      throw new Error("[mana] The console tools only exist in development.");

    this.views ??= this.app.runWithContext(() => this.mirror());

    return this.views;
  }

  // Listens to the store's actions (see action()) until the function it returns is called, or the scope
  // it was called in (a component's, a store's) is disposed.
  onAction(callback: (context: StoreActionContext) => void) {
    const stop = () => void this.listeners.delete(callback);

    this.listeners.add(callback);
    own({ dispose: stop });

    return stop;
  }

  // Calls `callback` with the state after each change: a deep watch (R15) of all of it (version included,
  // so a reset counts), belonging to the scope it was called in, so it stops with it. What the callback
  // throws is reported, not raised.
  subscribe(callback: (state: Readonly<Record<string, unknown>>) => void) {
    return watch(() => this.state(), state => {
      try {
        callback(state);
      } catch(error) {
        console.error(`[mana] A subscriber of the "${this.id}" store threw.`, error);
      }
    }, { deep: true });
  }

  // Keeps the state in storage (C6): what's saved is put back now, then a subscription in the app's scope
  // (so it outlives resets, which save the fresh state) saves it after every change. Problems with the
  // storage (none, full, refused) or with what's saved warn, and the store carries on in memory.
  private persist(persistence: StorePersistence<StoreBindings>) {
    const storage = resolveStorage(persistence.storage);
    const key = persistence.key ?? `mana:${this.id}`;
    const pick = persistence.pick;
    const serialize = persistence.serialize ?? ((state: object) => JSON.stringify(state));
    const deserialize = persistence.deserialize ?? ((text: string): unknown => JSON.parse(text));

    if(!storage) {
      if(DEVELOPMENT)
        console.warn(`[mana] The "${this.id}" store can't persist: its storage isn't available.`);

      return;
    }

    let text: string | null = null;

    try {
      text = storage.getItem(key);
    } catch(error) {
      if(DEVELOPMENT)
        console.warn(`[mana] The "${this.id}" store couldn't read its saved state.`, error);
    }

    if(text != null) {
      try {
        const saved = deserialize(text);

        const state = Object.keys(this.state());

        if(typeof saved == "object" && saved != null) {
          for(const [name, value] of Object.entries(saved)) {
            // restoreBinding() puts the value back, so it's called in production too; only the warning isn't.
            if((pick == null || pick.includes(name)) && state.includes(name) && !restoreBinding(this.bindings[name], value) && DEVELOPMENT)
              console.warn(`[mana] The "${this.id}" store's saved "${name}" doesn't fit its binding; it was left as it was.`);
          }
        }
      } catch(error) {
        if(DEVELOPMENT)
          console.warn(`[mana] The "${this.id}" store's saved state couldn't be read back; it starts fresh.`, error);
      }
    }

    let warned = false;

    this.app.runWithContext(() => this.subscribe(state => {
      const kept = pick == null ? state : Object.fromEntries(Object.entries(state).filter(([name]) => pick.includes(name)));
      const problem = persistence.serialize ? null : findUnserializable(kept, "state");

      if(problem && !warned) {
        warned = true;
        if(DEVELOPMENT)
          console.warn(`[mana] The "${this.id}" store persists ${problem}, which JSON can't keep; give it serialize and deserialize.`);
      }

      try {
        storage.setItem(key, serialize(kept));
      } catch(error) {
        if(DEVELOPMENT)
          console.warn(`[mana] The "${this.id}" store couldn't save its state.`, error);
      }
    }));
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
    const bindings: unknown = untrack(() => scope.run(() => collectHooks(null, this.setup)));

    if(typeof bindings != "object" || bindings == null)
      throw new Error(`The "${this.id}" store's setup must return an object of bindings.`);

    for(const key of Object.keys(bindings)) {
      if(DEVELOPMENT && key.startsWith("$"))
        console.warn(`[mana] The "${this.id}" store's "${key}" is hidden: names starting with "$" are Mana's.`);
    }

    return { bindings: { ...bindings }, scope };
  }

  private mirror(): StoreSnapshot {
    const state: Record<string, unknown> = {};
    const getters: Record<string, unknown> = {};
    const refresh = (copy: Record<string, unknown>, current: Readonly<Record<string, unknown>>) => {
      for(const key of Object.keys(copy)) {
        if(!Object.hasOwn(current, key))
          Reflect.deleteProperty(copy, key);
      }

      Object.assign(copy, current);
    };

    new Effect(() => {
      refresh(state, this.state());
      refresh(getters, this.getters());
    });

    return {
      id: this.id,
      state: new Proxy(state, {
        set: (_, key, next) => {
          const binding = typeof key == "string" && Object.hasOwn(this.bindings, key) ? this.bindings[key] : undefined;

          if(binding instanceof Signal)
            binding.value = next;
          else if(DEVELOPMENT)
            console.warn(`[mana] "${String(key)}" isn't a ref of the "${this.id}" store; change what's inside it instead.`);

          return true;
        },
      }),
      getters: new Proxy(getters, {
        set: (_, key) => {
          if(DEVELOPMENT)
            console.warn(`[mana] "${String(key)}" is a getter of the "${this.id}" store: it's worked out from its state.`);

          return true;
        },
      }),
    };
  }

  // The store's computed values, by name, private ones included.
  private getters() {
    this.version.value;

    const getters: Record<string, unknown> = {};

    for(const [key, value] of Object.entries(this.bindings)) {
      if(!key.startsWith("$") && isRef(value) && !(value instanceof Signal))
        getters[key] = value.value;
    }

    return getters;
  }

  // The state as $subscribe() hands it out: refs as their values, objects as they are, no computed values
  // or actions.
  private state() {
    this.version.value;

    const state: Record<string, unknown> = {};

    for(const [key, value] of Object.entries(this.bindings)) {
      if(key.startsWith("$") || typeof value == "function" || (isRef(value) && !(value instanceof Signal)))
        continue;

      state[key] = value instanceof Signal ? value.value : value;
    }

    return state;
  }

  // Whether the outside can see a binding: not Mana's `$` names, and not the store's private `_` ones,
  // which still count as its state (for $subscribe() and persistence).
  private owns(key: string) {
    this.version.value;

    return !key.startsWith("$") && !key.startsWith("_") && Object.hasOwn(this.bindings, key);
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

    const kind = key.startsWith("_") && Object.hasOwn(this.bindings, key) ? "is private to the store"
      : binding === undefined ? "isn't one of its bindings"
      : isRef(binding) ? "is a computed value"
      : typeof binding == "function" ? "is an action"
      : "isn't a ref (change what's inside it instead)";

    if(DEVELOPMENT)
      console.warn(`[mana] "${key}" can't be set on the "${this.id}" store: it ${kind}.`);
  }

  private action(key: string) {
    const existing = this.actions.get(key);

    if(existing)
      return existing;

    // $onAction() listeners hear the call first; then the action runs, and its `after` or `onError`
    // callbacks hear how it ended, once its promise settles if it returned one. What it returns or throws
    // reaches the caller unchanged.
    const action = (...args: unknown[]) => {
      const current = this.bindings[key];

      if(typeof current != "function")
        throw new Error(`"${key}" is no longer an action of the "${this.id}" store.`);

      const afters: ((result: unknown) => void)[] = [];
      const failures: ((error: unknown) => void)[] = [];

      for(const listener of [...this.listeners]) {
        this.safely(() => listener({
          name: key,
          args,
          after: callback => void afters.push(callback),
          onError: callback => void failures.push(callback),
        }));
      }

      const settle = (callbacks: readonly ((value: unknown) => void)[], value: unknown) => {
        for(const callback of callbacks)
          this.safely(() => callback(value));
      };

      let result: unknown;

      try {
        result = Reflect.apply(current, undefined, args);
      } catch(error) {
        settle(failures, error);

        throw error;
      }

      if(!(result instanceof Promise)) {
        settle(afters, result);

        return result;
      }

      return result.then(
        (value: unknown) => {
          settle(afters, value);

          return value;
        },
        (error: unknown) => {
          settle(failures, error);

          throw error;
        },
      );
    };

    this.actions.set(key, action);

    return action;
  }

  // Runs a listener's callback; what it throws is reported, so it can't stop the action or the others.
  private safely(callback: () => void) {
    try {
      callback();
    } catch(error) {
      console.error(`[mana] An action listener of the "${this.id}" store threw.`, error);
    }
  }
}
