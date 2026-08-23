import { pinnedEffect, RUN_EFFECT } from '#internal/effect';
import type Effect from '#reactivity/Effect';

export default abstract class Signal<TValue> {
  private readonly _effects: Set<Effect>;

  abstract get value(): TValue;

  abstract set value(value: TValue);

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
      if (effect.isActive)
        effect[RUN_EFFECT]();
      else
        this._effects.delete(effect);
    }
  }
}
