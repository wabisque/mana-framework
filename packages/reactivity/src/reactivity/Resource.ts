import { batch, own, untrack } from "#internal/tracking";
import type { Disposable } from "#reactivity";
import Effect from "#reactivity/Effect";
import Signal from "#reactivity/Signal";

// Data a page loads (R12), made by resource(): it calls `fetcher` now, and again whenever something the
// fetcher read before its first `await` changes (a period, a route param), or on reload(). `data`,
// `loading` and `error` are reactive, so a template can show placeholders, the data, or a message.
// Only the latest request counts: an answer that arrives after a newer request started, or after the
// component (or scope) that made the resource has gone, is ignored. While a new request is in flight,
// `data` keeps the last answer.
export default class Resource<TValue> implements Disposable {
  private readonly current;
  private disposed;
  private readonly effect;
  private readonly failure;
  private latest;
  private readonly pending;
  private readonly version;

  // The last answer, or undefined before the first.
  get data() {
    return this.current.value;
  }

  // What the latest request failed with, or null.
  get error() {
    return this.failure.value;
  }

  get loading() {
    return this.pending.value;
  }

  constructor(fetcher: () => TValue | PromiseLike<TValue>) {
    this.current = new Signal<TValue | undefined>(undefined);
    this.disposed = false;
    this.failure = new Signal<unknown>(null);
    this.latest = 0;
    this.pending = new Signal(false);
    this.version = new Signal(0);

    // Owned by the current scope, so its going ends the resource.
    own(this);

    this.effect = new Effect(() => {
      void this.version.value;

      const id = ++this.latest;
      let result: TValue | PromiseLike<TValue>;

      try {
        result = fetcher();
      } catch(error) {
        untrack(() => this.finish(id, () => this.failure.value = error));

        return;
      }

      untrack(() => batch(() => {
        this.pending.value = true;
        this.failure.value = null;
      }));

      Promise.resolve(result).then(
        (value: TValue) => this.finish(id, () => this.current.value = value),
        (error: unknown) => this.finish(id, () => this.failure.value = error),
      );
    });
  }

  dispose() {
    this.disposed = true;
    this.effect.dispose();
  }

  // Asks again, with the same inputs.
  reload() {
    this.version.value++;
  }

  // Applies an answer, unless a newer request has started or the resource has gone.
  private finish(id: number, apply: () => void) {
    if(this.disposed || id != this.latest)
      return;

    batch(() => {
      apply();
      this.pending.value = false;
    });
  }
}
