import { EFFECT_TRIGGER, pinEffect, unpinEffect } from '#internal/react';
import { SignalListener } from '#react';

export default class Effect {
  private _engaged;
  private readonly _listener;

  get engaged() {
    return this._engaged;
  }

  constructor(listener: SignalListener, delayed: boolean = false) {
    this._listener = listener;

    this._engaged = false;

    if (!delayed)
      this.engage();
  }

  disengage() {
    this._engaged = false;
  }

  engage() {
    if (this._engaged)
      return;

    pinEffect(this);

    try {
      this._listener();
    } catch (error) {
      throw error;
    } finally {
      unpinEffect();
    }

    this._engaged = true;
  }

  [EFFECT_TRIGGER]() {
    if (this._engaged)
      this._listener();
  }
}
