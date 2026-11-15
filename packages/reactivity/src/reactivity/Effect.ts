import {
  batch,
  changed,
  dequeue,
  enqueue,
  nextEffectId,
  observe,
  own,
  unsubscribe,
  within,
} from "#internal/tracking";
import type { ReactiveObserver, ReactiveSource } from "#reactivity";

// Runs a callback now, and again whenever something it read changes. Each run starts by forgetting
// what the previous run read, so a branch that's no longer taken stops triggering it.
export default class Effect implements ReactiveObserver {
  // Its place in the order effects were made: one made inside another's run (a row inside a list) has
  // a higher id than that one, and a flush runs the lower first.
  readonly id;
  readonly sources;

  private readonly callback;
  private disposed;
  private readonly scope;

  constructor(callback: () => void) {
    this.id = nextEffectId();
    this.sources = new Map<ReactiveSource, number>();
    this.callback = callback;
    this.disposed = false;
    this.scope = own(this);

    // The first run is a batch too: anything it writes waits until it has finished.
    batch(() => this.run());
  }

  // Stops for good: forgets its sources at once, so nothing can trigger it any more.
  dispose() {
    this.disposed = true;

    dequeue(this);
    unsubscribe(this);

    this.scope?.release(this);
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

  // Every run happens inside the scope the effect was created in, so what a later run creates (an m-if
  // branch's scope) belongs there too, not to whichever scope happens to be current during the flush.
  private run() {
    unsubscribe(this);
    within(this.scope, () => observe(this, this.callback));
  }
}
