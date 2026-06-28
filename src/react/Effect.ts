import { EFFECT_TRIGGER, pinEffect, unpinEffect } from '#internal/react';
import { SignalListener } from '#react';

export default class Effect {
  private _engaged: boolean;
  private readonly _listener: SignalListener;
  private _running: boolean;

  get engaged(): boolean {
    return this._engaged;
  }

  constructor(listener: SignalListener, delayed: boolean = false) {
    this._listener = listener;

    this._engaged = false;
    this._running = false;

    if (!delayed)
      this.engage();
  }

  disengage(): void {
    this._engaged = false;
  }

  engage(): void {
    if (this._engaged)
      return;

    this._engaged = true;

    this[EFFECT_TRIGGER]();
  }

  [EFFECT_TRIGGER](): void {
    if (!this._engaged || this._running)
      return;

    this._running = true;

    pinEffect(this);

    try {
      this._listener();
    } catch (error) {
      throw error;
    } finally {
      unpinEffect();

      this._running = false;
    }
  }
}
