import { drop, pin, TRIGGER_EFFECT, unpin } from '#internal/reactivity';
import type { SignalListener } from './types.ts';

export default class Effect {
  static trigger(effect: Effect) {
    effect.listener();
  }

  private engaged: boolean;
  private readonly listener: SignalListener;

  constructor(listener: SignalListener) {
    this.listener = listener;

    this.engaged = false;

    this.engage();
  }

  disengage(): void {
    drop(this);

    this.engaged = false;
  }

  engage(): void {
    if (this.engaged)
      return;

    pin(this);

    try {
      this.listener();
    } catch (error: any) {
      throw error;
    } finally {
      unpin();

      this.engaged = true;
    }
  }

  [TRIGGER_EFFECT](): void {
    this.listener();
  }
}
