import type { ComputeGetter, ComputeOptions, EffectCallback } from '#!';
import Computed from '#/Computed';
import Effect from '#/Effect';
import Ref from '#/Ref';

export function computed<TValue>(compute: ComputeGetter<TValue>): Computed<TValue>;
export function computed<TValue>(options: ComputeOptions<TValue>): Computed<TValue>;
export function computed<TValue>(computeOrOptions: ComputeGetter<TValue> | ComputeOptions<TValue>
) {
  return new Computed(typeof computeOrOptions == 'function' ? { get: computeOrOptions } : computeOrOptions);
}

export function effect(callback: EffectCallback) {
  return new Effect(callback);
}

export function ref<TValue>(value: TValue): Ref<TValue> {
  return new Ref(value);
}
