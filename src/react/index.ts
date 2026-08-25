import type { Setter } from '#!';
import type { REACTIVE_TARGET } from '#internal/reactive';
import type Signal from '#react/Signal';

export { default as Computed } from '#react/Computed';
export { default as Effect } from '#react/Effect';
export * from '#react/helpers';
export { default as Ref } from '#react/Ref';
export { default as Signal } from '#react/Signal';

export type ComputeGetter<TValue> = (oldValue?: TValue) => TValue;

export interface ComputeOptions<TValue> {
  get: ComputeGetter<TValue>;
  set: Setter<TValue>;
}

export type EffectCallback = () => void;

export type Reactive<TValue extends object> = {
  [TKey in keyof TValue]: TValue[TKey] extends Signal<infer IValue> ? IValue : TValue[TKey];
} & { readonly [REACTIVE_TARGET]: TValue };
