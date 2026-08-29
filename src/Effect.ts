import type { EffectCallback } from '#!';
import { pinEffect, RUN_EFFECT, unpinEffect } from '#internal/effect';

export default class Effect {
  private readonly callback;

  private isActiveState;
  private isRunningState;

  get isActive() {
    return this.isActiveState;
  }

  get isRunning() {
    return this.isRunningState;
  }

  constructor(callback: EffectCallback) {
    this.callback = callback;
    this.isActiveState = false;
    this.isRunningState = false;
  }

  activate() {
    if (this.isActive)
      return;

    this.isActiveState = true;

    this[RUN_EFFECT]();
  }

  deactivate() {
    this.isActiveState = false;
  }

  [RUN_EFFECT]() {
    if (this.isRunning || !this.isActive)
      return;

    this.isRunningState = true;

    pinEffect(this);

    try {
      this.callback();
    } catch (error) {
      throw error;
    } finally {
      unpinEffect(this);

      this.isRunningState = false;
    }
  }
}
