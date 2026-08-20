import type { Setter } from '#!';
import type { REACTIVE_TARGET } from '#internal/reactive';
import type Signal from '#reactivity/Signal';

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

export type Reactive<TValue extends object> = {
  [TKey in keyof TValue]: TValue[TKey] extends Signal<infer IValue> ? IValue : TValue[TKey];
} & { readonly [REACTIVE_TARGET]: TValue };
