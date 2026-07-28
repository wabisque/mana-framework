import type { ComponentData, NormalisedComponentData } from '#engine';
import { REACTIVE_TARGET } from '#internal/reactive';
import { Ref } from '#reactivity';

const COMPONENT_DATA_PROXY_HANDLERS: ProxyHandler<ComponentData> = {
  has: (target, key) => key != REACTIVE_TARGET && Object.hasOwn(target, key),
  get: (target, key, receiver) => {
    if (key == REACTIVE_TARGET)
      return target;

    if (typeof key == 'string' && Object.hasOwn(target, key)) {
      const value = Reflect.get(target, key, receiver);

      if (value instanceof Ref)
        return value.value;

      return value;
    }
  },
  set: (target, key, value, receiver) => {
    if (typeof key == 'string' && Object.hasOwn(target, key)) {
      if (target[key] instanceof Ref)
        return Reflect.set(target[key], 'value', value);

      return Reflect.set(target, key, value, receiver);
    }

    return false;
  },
  deleteProperty: () => false,
};

export function normaliseComponentData(data: ComponentData): NormalisedComponentData {
  return new Proxy(data, COMPONENT_DATA_PROXY_HANDLERS) as NormalisedComponentData;
}
