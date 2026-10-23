export { default as Computed } from "#reactivity/Computed";
export { default as Effect } from "#reactivity/Effect";
export { default as Ref } from "#reactivity/Ref";
export { default as Scope } from "#reactivity/Scope";
export { default as Signal } from "#reactivity/Signal";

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
