import { DEVELOPMENT } from "@mana-js/shared/mode";
import { traverse } from "#internal/reactive";
import { own, untrack } from "#internal/tracking";
import {
  Computed,
  Effect,
  Ref,
  Resource,
  Signal,
  WritableComputed,
} from "#reactivity";
import type {
  Disposable,
  WatchCallback,
  WatchCleanup,
  WatchOptions,
  WatchSource,
  WatchSourceValues,
  WatchStop,
  WritableAccessors,
} from "#reactivity";

// The onCleanup() of the watch callback that's running, for onWatcherCleanup().
let activeCleanup: WatchCleanup | null = null;

// A value derived from others: `computed(() => …)`. With a getter and a setter, `computed({ get, set })`,
// one that can be written too, its setter writing what it's derived from (F14).
export function computed<TValue>(getter: () => TValue): Computed<TValue>;
export function computed<TValue>(accessors: WritableAccessors<TValue>): WritableComputed<TValue>;
export function computed<TValue>(source: (() => TValue) | WritableAccessors<TValue>) {
  if(typeof source == "function")
    return new Computed(source);

  return new WritableComputed(() => source.get(), value => source.set(value));
}

export function effect(callback: () => void) {
  return new Effect(callback);
}

// Whether a value is read through `.value`: a ref, a signal or a computed value. Templates unwrap these.
export function isRef(value: unknown): value is Computed<unknown> | Signal<unknown> {
  return value instanceof Signal || value instanceof Computed;
}

export function ref<TValue>(value: TValue) {
  return new Ref(value);
}

// Loads data for a page (R12): see Resource. `const figures = resource(() => api.dashboard(period.value))`.
export function resource<TValue>(fetcher: () => TValue | PromiseLike<TValue>) {
  return new Resource(fetcher);
}

// Calls `callback` when what `source` gives changes (R15): a getter, a ref, a signal or a computed value,
// or a list of them. Only the source is tracked; the callback runs untracked, with the new value, the
// previous one, and onCleanup() to register what to undo before it runs again or when the watch stops.
// Options: `immediate` calls it once at the start too (with no previous value), `deep` reads everything
// inside the value, so a change anywhere in it counts, and `once` stops after the first call. It
// belongs to the scope it's created in, so it stops with it, or earlier through the function it returns.
//   watch(() => route.path, () => menuOpen.value = false)
//   watch([period, () => props.id], ([period, id], [lastPeriod, lastId]) => …)
export function watch<const TSources extends readonly WatchSource<unknown>[]>(sources: TSources, callback: WatchCallback<WatchSourceValues<TSources>>, options?: WatchOptions): WatchStop;
export function watch<TValue>(source: WatchSource<TValue>, callback: WatchCallback<TValue>, options?: WatchOptions): WatchStop;
// The overloads type the callback; here it's only called, so it's taken as any function.
export function watch(source: WatchSource<unknown> | readonly WatchSource<unknown>[], callback: (...args: never[]) => void, options: WatchOptions = {}): WatchStop {
  const { deep = false, immediate = false, once = false } = options;
  const read = isWatchSourceList(source) ? () => source.map(readWatchSource) : () => readWatchSource(source);
  const same = isWatchSourceList(source) ? sameItems : Object.is;

  let cleanup: (() => void) | null = null;
  let previous: unknown;
  let runner: Effect | null = null;
  let started = false;
  let stopped = false;

  function clean() {
    const undo = cleanup;

    cleanup = null;
    undo?.();
  }

  // The cleanup also runs when the scope goes, not only when the callback runs again.
  const tidy: Disposable = { dispose: clean };
  const scope = own(tidy);

  function stop() {
    stopped = true;
    runner?.dispose();
    clean();
    scope?.release(tidy);
  }

  runner = effect(() => {
    if(stopped)
      return;

    const value = read();

    if(deep)
      traverse(value);

    untrack(() => {
      const first = !started;
      const last = previous;

      started = true;
      previous = value;

      // An unchanged value doesn't call it, unless it's watched deeply: then it's the inside that changed.
      if(first ? !immediate : !deep && same(value, last))
        return;

      clean();
      const onCleanup: WatchCleanup = undo => void (cleanup = undo);

      const outer = activeCleanup;

      activeCleanup = onCleanup;

      try {
        Reflect.apply(callback, undefined, [value, first ? undefined : last, onCleanup]);
      } finally {
        activeCleanup = outer;
      }

      if(once)
        stop();
    });
  });

  // Stopped during its first run (immediate and once): the effect only exists now.
  if(stopped)
    runner.dispose();

  return stop;
}

// Registers what to undo before the running watch callback runs again, or when its watch stops (R15) — the
// callback's onCleanup(), without naming the parameters before it. Called while a watch callback runs,
// before anything it awaits; anywhere else it warns, unless `failSilently`.
//   watch(token, token => { const controller = new AbortController(); onWatcherCleanup(() => controller.abort()); … })
export function onWatcherCleanup(cleanup: () => void, failSilently = false) {
  if(activeCleanup)
    activeCleanup(cleanup);
  else if(DEVELOPMENT && !failSilently)
    console.warn("[mana] onWatcherCleanup() only works while a watch callback runs, before anything it awaits.");
}

function isWatchSourceList(source: WatchSource<unknown> | readonly WatchSource<unknown>[]): source is readonly WatchSource<unknown>[] {
  return Array.isArray(source);
}

function readWatchSource(source: WatchSource<unknown>) {
  return typeof source == "function" ? source() : source.value;
}

// Whether two lists of watched values hold the same values, in order.
function sameItems(a: unknown, b: unknown) {
  return Array.isArray(a) && Array.isArray(b) && a.length == b.length && a.every((item, index) => Object.is(item, b[index]));
}

