import type Computed from "#reactivity/Computed";
import type Signal from "#reactivity/Signal";

export { default as Computed } from "#reactivity/Computed";
export { default as Effect } from "#reactivity/Effect";
export { default as Ref } from "#reactivity/Ref";
export { default as Resource } from "#reactivity/Resource";
export { default as Scope } from "#reactivity/Scope";
export { default as Signal } from "#reactivity/Signal";
export { default as WritableComputed } from "#reactivity/WritableComputed";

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

// What watch() calls (R15): with the new value, the previous one (none on an immediate first call), and
// onCleanup() to register what to undo before it's called again or when the watch stops.
// What `computed({ get, set })` takes: how the value is read, and what writing it does.
export interface WritableAccessors<TValue> {
  get(): TValue;
  set(value: TValue): void;
}

export type WatchCallback<TValue> = (value: TValue, oldValue: TValue | undefined, onCleanup: WatchCleanup) => void;

export type WatchCleanup = (cleanup: () => void) => void;

export interface WatchOptions {
  // Reads everything inside the value, so a change anywhere in it calls the callback.
  deep?: boolean;
  // Calls the callback once at the start too.
  immediate?: boolean;
  // Stops after the first call.
  once?: boolean;
}

// What watch() watches: a getter, or a ref, signal or computed value.
export type WatchSource<TValue> = (() => TValue) | Computed<TValue> | Signal<TValue>;

// The values of a list of sources, in order: watch([period, () => props.id], ([period, id]) => …).
export type WatchSourceValues<TSources extends readonly WatchSource<unknown>[]> = {
  [TKey in keyof TSources]: TSources[TKey] extends WatchSource<infer IValue> ? IValue : never;
};

// Stops a watch before its scope does.
export type WatchStop = () => void;

