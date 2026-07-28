import type { Setter } from '#!';
import type { REACTIVE_TARGET } from '#internal/reactive';

export { default as Computed } from '#reactivity/Computed';
export { default as Effect } from '#reactivity/Effect';
export * from '#reactivity/helpers';
export { default as Ref } from '#reactivity/Ref';
export { default as Signal } from '#reactivity/Signal';

export type ComputeGetter<TValue> = (oldValue?: TValue) => TValue;

export interface ComputeOptions<TValue> {
  get: ComputeGetter<TValue>;
  set: Setter<TValue>;
}

export type EffectCallback = () => void;

export type Reactive<TValue extends object> = TValue & { [REACTIVE_TARGET]: TValue };
