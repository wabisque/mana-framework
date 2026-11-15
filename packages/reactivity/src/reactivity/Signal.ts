import { batch, track } from "#internal/tracking";
import type { ReactiveObserver, ReactiveSource } from "#reactivity";

// The one primitive: a value that records who reads it, and tells them when it changes.
export default class Signal<TValue> implements ReactiveSource {
  readonly observers;

  private current;
  private versionState;

  get value() {
    track(this);

    return this.current;
  }

  // Writing marks everything downstream first (computed values go stale, effects are queued), then the
  // queued effects run once the write's batch ends. Writing the same value does nothing.
  set value(value: TValue) {
    if(Object.is(value, this.current))
      return;

    this.current = value;
    this.versionState++;

    batch(() => {
      for(const observer of this.observers)
        observer.mark();
    });
  }

  get version() {
    return this.versionState;
  }

  constructor(value: TValue) {
    this.observers = new Set<ReactiveObserver>();
    this.current = value;
    this.versionState = 0;
  }

  // Reads the value without tracking it.
  peek() {
    return this.current;
  }

  // A signal is always up to date.
  refresh() {}
}
