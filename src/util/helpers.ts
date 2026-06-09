import { Computed, Effect, Ref, SignalListener, type SignalGetter } from '#reactivity';

export function computed<TValue>(getter: SignalGetter<TValue>): Computed<TValue> {
  return new Computed(getter);
}

export function effect(listener: SignalListener): Effect {
  return new Effect(listener);
}

export function ref<TValue>(value: TValue): Ref<TValue> {
  return new Ref(value);
}
