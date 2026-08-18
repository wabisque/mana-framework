import { pinEffect, RUN_EFFECT, unpinEffect } from '#internal/effect';
import type { EffectCallback } from '#reactivity';

export default class Effect {
  private readonly _callback: EffectCallback;

  private _isActive: boolean;
  private _isRunning: boolean;

  get isActive(): boolean {
    return this._isActive;
  }

  get isRunning(): boolean {
    return this._isActive && this._isRunning;
  }

  constructor(callback: EffectCallback, lazy: boolean = false) {
    this._callback = callback;

    this._isActive = false;
    this._isRunning = false;

    if (!lazy)
      this.activate();
  }

  activate() {
    if (this.isActive)
      return;

    this._isActive = true;

    this[RUN_EFFECT]();
  }

  deactivate() {
    this._isActive = false;
  }

  [RUN_EFFECT]() {
    if (this.isRunning || !this.isActive)
      return;

    this._isRunning = true;

    pinEffect(this);

    try {
      this._callback();
    } catch (error) {
      throw error;
    } finally {
      unpinEffect(this);

      this._isRunning = false;
    }
  }
}
