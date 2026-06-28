import { EntityDataMap, EntityContext } from '#core';
import { REACTIVE_PROXY_TARGET } from '#internal/react';
import { Ref } from '#react';

const ENTITY_CONTEXT_PROXY_HANDLER: ProxyHandler<EntityDataMap> = {
  has: (target, key) => key != REACTIVE_PROXY_TARGET && Object.hasOwn(target, key),
  get: (target, key) => {
    if (key == REACTIVE_PROXY_TARGET)
      return target;

    if (typeof key == 'string' && Object.hasOwn(target, key)) {
      const value = target[key];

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

export function generateEntityContext<TMap extends EntityDataMap>(map: TMap): EntityContext<TMap> {
  return new Proxy(map, ENTITY_CONTEXT_PROXY_HANDLER) as EntityContext<TMap>;
}
