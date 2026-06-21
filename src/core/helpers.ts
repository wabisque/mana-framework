import { ComponentContext, ComponentDefinition, ComponentProxifiedContext } from '#core';
import Application from '#core/Application';
import { REACTIVE_PROXY_TARGET } from '#internal/react';
import { Ref } from '#react';

export function createApp(component: ComponentDefinition) {
  return new Application(component);
}

export function proxifyComponentContext<TContext extends ComponentContext>(context: TContext): ComponentProxifiedContext<TContext> {
  return new Proxy(context, {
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
      if (typeof key == 'string' && Object.hasOwn(target, key))
        return Reflect.set(target, key, value, receiver);

      return false;
    },
    deleteProperty: () => false,
  }) as ComponentProxifiedContext<TContext>;
}
