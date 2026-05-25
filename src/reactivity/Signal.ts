import type { SignalSubscriber } from '#!';

export default abstract class Signal {
  private static activeSubscriber: SignalSubscriber | null;

  static {
    this.activeSubscriber = null;
  }

  static subscribe(subscriber: SignalSubscriber): void {
    this.activeSubscriber = subscriber;
  }

  static unsubscribe(): void {
    this.activeSubscriber = null;
  }

  private subscribers: Set<SignalSubscriber>;

  constructor() {
    this.subscribers = new Set;
  }

  protected track(): void {
    if (Signal.activeSubscriber)
      this.subscribers.add(Signal.activeSubscriber);
  }

  protected trigger(): void {
    this.subscribers.forEach(subscriber => subscriber());
  }
}
