import type { Subscriber } from '#!';
import Signal from './Signal.ts';

export default class Effect {
  private readonly subscriber: Subscriber;

  constructor(callback: Subscriber) {
    this.subscriber = callback;

    this.run();
  }

  run(): void {
    Signal.subscribe(this.subscriber);

    try {
      this.subscriber();
    } catch (error: any) {
      throw error;
    } finally {
      Signal.subscribe(null);
    }
  }
}
