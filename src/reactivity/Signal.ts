import { dropped, pinned, TRIGGER_EFFECT } from '#internal/reactivity';
import type Effect from './Effect.ts';

export default abstract class Signal<TValue> {
  private readonly effects: Set<Effect>;
  protected abstract _value: TValue;

  abstract get value(): TValue;
  abstract set value(value: TValue);

  constructor() {
    this.effects = new Set;
  }

  protected track(): void {
    const effect = pinned();

    if (effect)
      this.effects.add(effect);
  }

  protected trigger(): void {
    for (const effect of this.effects) {
      if (!dropped(effect))
        effect[TRIGGER_EFFECT]();
      else
        this.effects.delete(effect);
    }
  }
}
