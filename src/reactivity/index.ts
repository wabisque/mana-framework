import type { TARGET } from '#internal/reactive';

export { default as Effect } from '#reactivity/Effect';
export * from '#reactivity/helpers';
export { default as Ref } from '#reactivity/Ref';
export { default as Signal } from '#reactivity/Signal';

export type EffectCallback = () => void;

export type Reactive<TValue extends object> = TValue & { [TARGET]: TValue };
