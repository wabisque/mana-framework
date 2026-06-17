import { drop, pin, TRIGGER_EFFECT, unpin } from '#internal/reactivity';
import { SignalListener } from './types.ts';

export default class Effect {
  private _engaged: boolean;
  private readonly _listener: SignalListener;

  constructor(listener: SignalListener) {
    this._listener = listener;

    this._engaged = false;

    this.engage();
  }

  disengage(): void {
    drop(this);

    this._engaged = false;
  }

  engage(): void {
    if (this._engaged)
      return;

    pin(this);

    try {
      this._listener();
    } catch (error: any) {
      throw error;
    } finally {
      unpin();

      this._engaged = true;
    }
  }

  [TRIGGER_EFFECT](): void {
    this._listener();
  }
}
