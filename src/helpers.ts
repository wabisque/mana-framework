import type { Component, ComponentData, ComponentOptions, ComputeGetter, ComputeOptions } from '#!';
import Application from '#/Application';
import Computed from '#/Computed';
import Ref from '#/Ref';

export function computed<TValue>(compute: ComputeGetter<TValue>): Computed<TValue>;
export function computed<TValue>(options: ComputeOptions<TValue>): Computed<TValue>;
export function computed<TValue>(computeOrOptions: ComputeGetter<TValue> | ComputeOptions<TValue>
) {
  return new Computed(computeOrOptions as any);
}

export function createApp(rootComponent: Component<any>) {
  return new Application(rootComponent);
}

export function defineComponent<TData extends ComponentData>(options: ComponentOptions<TData>): Component<TData> {
  return {
    template: [],
    setup: options.setup,
  };
}

export function ref<TValue>(value: TValue) {
  return new Ref(value);
}
