import Effect from './Effect.ts';

export default abstract class Signal<TValue> {
  private static readonly droppedEffects: WeakSet<Effect> = new WeakSet;
  private static pinnedEffect: Effect | null = null;

  static drop(effect: Effect): void {
    this.droppedEffects.add(effect);
  }

  static pin(effect: Effect): void {
    this.droppedEffects.delete(effect);

    this.pinnedEffect = effect;
  }

  static unpin(): void {
    this.pinnedEffect = null;
  }

  private readonly effects: Set<Effect>;
  protected abstract state: TValue;

  abstract get value(): TValue;
  abstract set value(value: TValue);

  constructor() {
    this.effects = new Set;
  }

  protected track(): void {
    if (Signal.pinnedEffect && !Signal.droppedEffects.has(Signal.pinnedEffect))
      this.effects.add(Signal.pinnedEffect);
  }

  protected trigger(): void {
    for (const effect of this.effects) {
      if (!Signal.droppedEffects.has(effect))
        effect.trigger();
      else
        this.effects.delete(effect);
    }
  }
}
