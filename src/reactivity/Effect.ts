import { pinEffect, RUN, unpinEffect } from '#internal/effect';
import type { EffectCallback } from '#reactivity';

export default class Effect {
  private readonly _callback: EffectCallback;

  private _active: boolean;
  private _running: boolean;

  get active(): boolean {
    return this._active;
  }

  constructor(callback: EffectCallback, lazy: boolean = false) {
    this._callback = callback;

    this._active = false;
    this._running = false;

    if (!lazy)
      this.activate();
  }

  activate() {
    if (this._active)
      return;

    this._active = true;

    this[RUN]();
  }

  deactivate() {
    this._active = false;
  }

  [RUN]() {
    if (this._running || !this._active)
      return;

    this._running = true;

    pinEffect(this);

    try {
      this._callback();
    } catch (error) {
      throw error;
    } finally {
      unpinEffect(this);

      this._running = false;
    }
  }
}
