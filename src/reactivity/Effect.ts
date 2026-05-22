import { SignalSubscriber } from '#!';
import Signal from './Signal.ts';

export default class Effect {
  private readonly subscriber: SignalSubscriber;

  constructor(subscriber: SignalSubscriber) {
    this.subscriber = subscriber;

    this.run();
  }

  run(): void {
    Signal.subscribe(this.subscriber);

    try {
      this.subscriber();
    } catch (error: any) {
      throw error;
    } finally {
      Signal.unsubscribe();
    }
  }
}
