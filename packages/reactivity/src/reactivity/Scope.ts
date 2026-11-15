import { own, within } from "#internal/tracking";
import type { Disposable } from "#reactivity";

// Owns the effects, computed values and inner scopes created while it's running something. Disposing
// it disposes all of them, which is how a component or an m-if branch cleans up after itself (R9).
export default class Scope implements Disposable {
  private disposed;
  private readonly owned;

  // The scope it was created in, if any. inject() climbs these to find a provider (C6).
  readonly parent;

  constructor() {
    this.disposed = false;
    this.owned = new Set<Disposable>();

    // A scope created inside another belongs to it.
    this.parent = own(this);
  }

  adopt(item: Disposable) {
    if(this.disposed)
      throw new Error("Can't add to a disposed scope.");

    this.owned.add(item);
  }

  dispose() {
    if(this.disposed)
      return;

    this.disposed = true;

    for(const item of this.owned)
      item.dispose();

    this.owned.clear();

    // Disposed on its own (an m-if branch switching), it leaves its parent, so the parent doesn't keep
    // every branch it has ever shown.
    this.parent?.release(this);
  }

  release(item: Disposable) {
    this.owned.delete(item);
  }

  // Runs `callback` with this as the current scope: what it creates belongs to this scope.
  run<TResult>(callback: () => TResult) {
    return within(this, callback);
  }
}
