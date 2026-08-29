import type { Effect } from '#!';
import { pinnedEffect, RUN_EFFECT } from '#internal/effect';

export default abstract class Signal<TValue> {
  private readonly effects;

  abstract get value(): TValue;
  abstract set value(value: TValue);

  constructor() {
    this.effects = new Set<Effect>();
  }

  protected track() {
    const effect = pinnedEffect();

    if (effect)
      this.effects.add(effect);
  }

  protected trigger() {
    for (const effect of this.effects) {
      if (!effect.isActive)
        this.effects.delete(effect);
      else
        effect[RUN_EFFECT]();
    }
  }
}
