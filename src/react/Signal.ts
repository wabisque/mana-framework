import { EFFECT_TRIGGER, pinnedEffect } from '#internal/react';
import type Effect from '#react/Effect';

export default abstract class Signal {
  private readonly _effects: Set<Effect>;

  constructor() {
    this._effects = new Set();
  }

  protected _track() {
    const effect: Effect | null = pinnedEffect();

    if (effect && effect.engaged)
      this._effects.add(effect);
  }

  protected _trigger() {
    for (const effect of this._effects) {
      if (effect.engaged)
        effect[EFFECT_TRIGGER]();
      else
        this._effects.delete(effect);
    }
  }
}
