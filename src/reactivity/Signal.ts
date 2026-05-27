import type { Subscriber } from '#!';

export default abstract class Signal {
  private static subscriber: Subscriber | null;

  static {
    this.subscriber = null;
  }

  static subscribe(subscriber: Subscriber | null): void {
    this.subscriber = subscriber;
  }

  private readonly callbacks: Set<Subscriber>;

  constructor() {
    this.callbacks = new Set;
  }

  protected track(): void {
    if (Signal.subscriber)
      this.callbacks.add(Signal.subscriber);
  }

  protected trigger(): void {
    for (const callback of this.callbacks)
      callback();
  }
}
