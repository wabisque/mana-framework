import type { REACTIVE_PROXY_DISPOSE, REACTIVE_PROXY_EFFECTS, REACTIVE_PROXY_TARGET } from '#internal/react';
import type Effect from '#react/Effect';

export type ComputeGetter<TValue> = (previous?: TValue) => TValue;

export type ReactiveDisposer = () => void;

export type ReactiveEffectMap<TValue extends object> = { [key in keyof TValue]?: Set<Effect> };

export type ReactiveProxy<TValue extends object> = TValue
  & {
    [REACTIVE_PROXY_DISPOSE]: ReactiveDisposer;
    [REACTIVE_PROXY_EFFECTS]: ReactiveEffectMap<TValue>;
    [REACTIVE_PROXY_TARGET]: TValue;
  };

export type SignalListener = () => void;

export { default as Computed } from '#react/Computed';
export { default as Effect } from '#react/Effect';
export * from '#react/helpers';
export { default as Ref } from '#react/Ref';
export { default as Signal } from '#react/Signal';
