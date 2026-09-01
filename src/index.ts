import type Signal from '#/Signal';
import type { REACTIVE_TARGET } from '#/internal/reactive';

export { default as Computed } from '#/Computed';
export { default as Effect } from '#/Effect';
export { default as Ref } from '#/Ref';
export { default as Signal } from '#/Signal';
export * from '#/helpers';
export * from '#/reactive';

export interface Component<TData extends ComponentData> {
  template: any[];
  setup: ComponentDataFactory<TData>;
}

export interface ComponentData {
  [key: string]: any;
}

export type ComponentDataFactory<TData extends ComponentData> = () => TData;

export interface ComponentOptions<TData extends ComponentData> {
  template?: string;
  setup: ComponentDataFactory<TData>;
}

export type ComputeGetter<TValue> = (oldValue?: TValue) => TValue;

export interface ComputeOptions<TValue> {
  get: ComputeGetter<TValue>;
  set?: Setter<TValue>;
}

export type EffectCallback = () => void;

export type Getter<TValue> = () => TValue;

export type Reactive<TValue extends object> = {
  [TKey in keyof TValue]: TValue[TKey] extends Signal<infer IInner> ? IInner : TValue[TKey];
} & { readonly [REACTIVE_TARGET]: TValue };

export type Setter<TValue> = (value: TValue) => void;
