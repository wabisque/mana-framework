import Signal from './Signal.ts';
import type { SignalListener } from './types.ts';

export default class Effect {
  private engaged: boolean;
  private readonly listener: SignalListener;

  constructor(listener: SignalListener) {
    this.listener = listener;

    this.engaged = false;

    this.engage();
  }

  disengage(): void {
    Signal.drop(this);

    this.engaged = false;
  }

  engage(): void {
    if (this.engaged)
      return;

    Signal.pin(this);

    try {
      this.trigger();
    } catch (error: any) {
      throw error;
    } finally {
      Signal.unpin();

      this.engaged = true;
    }
  }

  trigger() {
    this.listener();
  }
}
