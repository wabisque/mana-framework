import {
  batch,
  changed,
  dequeue,
  enqueue,
  observe,
  own,
  unsubscribe,
} from "#internal/tracking";
import type { ReactiveObserver, ReactiveSource } from "#reactivity";

// Runs a callback now, and again whenever something it read changes. Each run starts by forgetting
// what the previous run read, so a branch that's no longer taken stops triggering it.
export default class Effect implements ReactiveObserver {
  readonly sources;

  private readonly callback;
  private disposed;

  constructor(callback: () => void) {
    this.sources = new Map<ReactiveSource, number>();
    this.callback = callback;
    this.disposed = false;

    own(this);

    // The first run is a batch too: anything it writes waits until it has finished.
    batch(() => this.run());
  }

  // Stops for good: forgets its sources at once, so nothing can trigger it any more.
  dispose() {
    this.disposed = true;

    dequeue(this);
    unsubscribe(this);
  }

  mark() {
    if(!this.disposed)
      enqueue(this);
  }

  // Called by the flush: runs only if something it read really changed.
  update() {
    if(!this.disposed && changed(this))
      this.run();
  }

  private run() {
    unsubscribe(this);
    observe(this, this.callback);
  }
}
