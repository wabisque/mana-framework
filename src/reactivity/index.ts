export { default as Computed } from "#reactivity/Computed";
export { default as Effect } from "#reactivity/Effect";
export { default as Ref } from "#reactivity/Ref";
export { default as Resource } from "#reactivity/Resource";
export { default as Scope } from "#reactivity/Scope";
export { default as Signal } from "#reactivity/Signal";

// What readonly() hands out: the same shape, read-only all the way down. Functions stay as they are, and
// Maps, Sets and arrays become their read-only kinds.
export type DeepReadonly<TValue> = TValue extends (...args: never[]) => unknown
  ? TValue
  : (TValue extends ReadonlyMap<infer IKey, infer IItem>
    ? ReadonlyMap<DeepReadonly<IKey>, DeepReadonly<IItem>>
    : (TValue extends ReadonlySet<infer IItem>
      ? ReadonlySet<DeepReadonly<IItem>>
      : (TValue extends readonly (infer IItem)[]
        ? readonly DeepReadonly<IItem>[]
        : (TValue extends object
            ? { readonly [TKey in keyof TValue]: DeepReadonly<TValue[TKey]> } : TValue))));

// Something that can be disposed of: an effect, a computed value, or a scope holding them.
export interface Disposable {
  dispose(): void;
}

// Something that reads reactive values and wants to hear when they change: effects and computed values.
// `sources` maps what it read to the version it saw, so it can tell later whether anything really changed.
export interface ReactiveObserver {
  readonly sources: Map<ReactiveSource, number>;
  mark(): void;
}

// Something that can be read reactively: signals and computed values. `version` goes up whenever the
// value changes; `refresh()` brings a computed value up to date (a signal is always up to date).
export interface ReactiveSource {
  readonly observers: Set<ReactiveObserver>;
  readonly version: number;
  refresh(): void;
}
