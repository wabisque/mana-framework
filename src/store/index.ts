import type { Computed, Signal } from "#reactivity";

export { default as StoreInstance } from "#store/StoreInstance";
export { default as StoreRegistry } from "#store/StoreRegistry";

// What a store's setup returns, by name (C6): its state (refs and reactive objects), its getters (computed
// values) and its actions (functions). Names starting with `$` are kept for Mana's own (`$id`, `$reset`).
export type StoreBindings = Readonly<Record<string, unknown>>;

export type StoreSetup<TBindings extends StoreBindings> = () => TBindings;

// A store as everything outside it sees it, from its useX(): refs and computed values read as their
// values, and everything else as it is. A ref can be assigned (`store.count = 2` sets it); anything else
// can't be replaced, though a reactive object's insides can be changed. A store that wants to keep its
// state to its own actions hands out a computed value or a readonly() view instead.
export type Store<TBindings extends StoreBindings> = {
  -readonly [TKey in StoreKey<TBindings> as TBindings[TKey] extends Signal<unknown> ? TKey : never]: StoreValue<TBindings[TKey]>
} & {
  readonly [TKey in StoreKey<TBindings> as TBindings[TKey] extends Signal<unknown> ? never : TKey]: StoreValue<TBindings[TKey]>
} & StoreApi;

// A store's names, without the `$` ones, which are Mana's.
export type StoreKey<TBindings extends StoreBindings> = Exclude<keyof TBindings, `$${string}`>;

export type StoreValue<TValue> = TValue extends Signal<infer IInner>
  ? IInner
  : (TValue extends Computed<infer IInner> ? IInner : TValue);

// What every store has besides its own bindings.
export interface StoreApi {
  // The name it was defined with.
  readonly $id: string;
  // Puts the store back as it started, by running its setup again.
  $reset(): void;
}
