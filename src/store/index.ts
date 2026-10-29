import type { Computed, Signal } from "#reactivity";

export { default as StoreInstance } from "#store/StoreInstance";
export { default as StoreRegistry } from "#store/StoreRegistry";

// What a store's setup returns, by name (C6): its state (refs and reactive objects), its getters (computed
// values) and its actions (functions). Names starting with `$` are kept for Mana's own (`$id`, `$reset`);
// names starting with `_` are the store's private ones: its useX() doesn't show them, but they're still
// state, for $subscribe() and persistence.
export type StoreBindings = Readonly<Record<string, unknown>>;

export type StoreSetup<TBindings extends StoreBindings> = () => TBindings;

// What defineStore() can say about a store besides its setup.
export interface StoreOptions<TBindings extends StoreBindings> {
  // Keeps the store's state across reloads (true for the defaults).
  persist?: boolean | StorePersistence<TBindings>;
}

// How a store keeps its state: in localStorage ("local", the default), sessionStorage ("session") or
// any storage-like object, under `key` (`mana:<id>` by default). `pick` names the state to keep (all of
// it by default); it's saved as JSON unless `serialize` and `deserialize` say otherwise. The saved state
// is put back when the store is built, and saved again after every change.
export interface StorePersistence<TBindings extends StoreBindings> {
  key?: string;
  pick?: readonly (keyof StoreState<TBindings>)[];
  storage?: "local" | "session" | StoreStorage;
  serialize?(state: Partial<StoreState<TBindings>>): string;
  deserialize?(text: string): unknown;
}

export type StoreStorage = Pick<Storage, "getItem" | "setItem">;

// A store as everything outside it sees it, from its useX(): refs and computed values read as their
// values, and everything else as it is. A ref can be assigned (`store.count = 2` sets it); anything else
// can't be replaced, though a reactive object's insides can be changed. A store that wants to keep its
// state to its own actions hands out a computed value or a readonly() view instead.
export type Store<TBindings extends StoreBindings> = {
  -readonly [TKey in StoreKey<TBindings> as TBindings[TKey] extends Signal<unknown> ? TKey : never]: StoreValue<TBindings[TKey]>
} & {
  readonly [TKey in StoreKey<TBindings> as TBindings[TKey] extends Signal<unknown> ? never : TKey]: StoreValue<TBindings[TKey]>
} & StoreApi<TBindings>;

// The names a store shows: not Mana's `$` ones, nor its own private `_` ones.
export type StoreKey<TBindings extends StoreBindings> = Exclude<StoreStateKey<TBindings>, `_${string}`>;

// The names a store's state can have: its private `_` ones included.
export type StoreStateKey<TBindings extends StoreBindings> = Exclude<Extract<keyof TBindings, string>, `$${string}`>;

export type StoreValue<TValue> = TValue extends Signal<infer IInner>
  ? IInner
  : (TValue extends Computed<infer IInner> ? IInner : TValue);

// What the console tools show of a store (`__MANA__.stores()`): its state, private bindings included, and
// its getters, as views that follow the store. Setting a ref's key in `state` sets the ref.
export interface StoreSnapshot {
  id: string;
  state: Record<string, unknown>;
  getters: Readonly<Record<string, unknown>>;
}

// What every store has besides its own bindings. $subscribe() and $onAction() return a function that
// stops listening; called in a component's setup() or in a store, they also stop when that goes away.
export interface StoreApi<TBindings extends StoreBindings> {
  // The name it was defined with.
  readonly $id: string;
  // Calls `callback` with the store's state each time it changes: any ref or reactive object the store
  // hands out, at any depth ($reset() included).
  $subscribe(callback: (state: StoreState<TBindings>) => void): () => void;
  // Calls `callback` before each of the store's actions runs, with its name and arguments, and ways to
  // hear how it ended (an async action once it settles).
  $onAction(callback: (context: StoreActionContext<StoreActionName<TBindings>>) => void): () => void;
  // Puts the store back as it started, by running its setup again.
  $reset(): void;
}

// A store's state: its refs (as values) and objects, private ones included, without its computed values
// and actions.
export type StoreState<TBindings extends StoreBindings> = {
  readonly [TKey in StoreStateKey<TBindings> as TBindings[TKey] extends Computed<unknown> | ((...args: never[]) => unknown) ? never : TKey]: StoreValue<TBindings[TKey]>
};

// The names of a store's actions.
export type StoreActionName<TBindings extends StoreBindings> = {
  [TKey in StoreKey<TBindings>]: TBindings[TKey] extends (...args: never[]) => unknown ? TKey : never
}[StoreKey<TBindings>];

// One call of an action, as $onAction() hears it. `after` runs with what it returned (what its promise
// resolved to, for an async one), and `onError` with what it threw (or rejected with).
export interface StoreActionContext<TName extends string = string> {
  name: TName;
  args: readonly unknown[];
  after(callback: (result: unknown) => void): void;
  onError(callback: (error: unknown) => void): void;
}
