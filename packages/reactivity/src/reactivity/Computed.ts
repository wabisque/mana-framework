import {
  changed,
  observe,
  own,
  track,
  unsubscribe,
} from "#internal/tracking";
import type { ReactiveObserver, ReactiveSource } from "#reactivity";

// A value derived from other reactive values. It's lazy: a change only marks it stale, and it
// recalculates when it's next read, and only if one of its sources really changed. Its own version
// only goes up when the result changes, so observers of an unchanged result don't run.
export default class Computed<TValue> implements ReactiveObserver, ReactiveSource {
  readonly observers;
  readonly sources;

  private computing;
  private current: { value: TValue } | null;
  private readonly getter;
  private stale;
  private versionState;

  get value(): TValue {
    this.refresh();

    track(this);

    if(!this.current)
      throw new Error("A computed value has no result.");

    return this.current.value;
  }

  get version() {
    return this.versionState;
  }

  constructor(getter: () => TValue) {
    this.observers = new Set<ReactiveObserver>();
    this.sources = new Map<ReactiveSource, number>();
    this.getter = getter;
    this.computing = false;
    this.current = null;
    this.stale = true;
    this.versionState = 0;

    own(this);
  }

  dispose() {
    unsubscribe(this);

    this.stale = true;
  }

  // A source changed: this value is stale, and so is everything that reads it.
  mark() {
    if(this.stale)
      return;

    this.stale = true;

    for(const observer of this.observers)
      observer.mark();
  }

  refresh() {
    if(this.computing)
      throw new Error("A computed value depends on itself.");

    if(!this.stale)
      return;

    this.stale = false;

    // Marked stale, but none of the sources ended up with a different value: nothing to do.
    if(this.current && !changed(this))
      return;

    this.computing = true;

    try {
      unsubscribe(this);

      const value = observe(this, this.getter);

      if(!this.current || !Object.is(value, this.current.value)) {
        this.current = { value };
        this.versionState++;
      }
    } finally {
      this.computing = false;
    }
  }
}
