import { pinnedEffect, RUN } from '#internal/effect';
import type Effect from '#reactivity/Effect';

export default abstract class Signal {
  private readonly _effects: Set<Effect>;

  constructor() {
    this._effects = new Set;
  }

  protected _track(): void {
    const effect = pinnedEffect();

    if (effect)
      this._effects.add(effect);
  }

  protected _trigger(): void {
    for (const effect of this._effects) {
      if (effect.active)
        effect[RUN]();
      else
        this._effects.delete(effect);
    }
  }
}
