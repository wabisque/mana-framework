import {
  EFFECT_TRIGGER,
  pinnedEffect,
  REACTIVE_PROXY_DISPOSE,
  REACTIVE_PROXY_EFFECTS,
  REACTIVE_PROXY_TARGET
} from '#internal/react';
import { Computed, ComputeGetter, Effect, ReactiveEffectMap, ReactiveProxy, Ref, SignalListener } from '#react';

const _reactiveProxies = new WeakMap<object, ReactiveProxy<object>>();

export function computed<TValue>(getter: ComputeGetter<TValue>) {
  return new Computed(getter);
}

export function effect(listener: SignalListener, delayed?: boolean) {
  return new Effect(listener, delayed);
}

export function ref<TValue>(value: TValue) {
  return new Ref(value);
}

export function reactive<TValue extends object>(value: TValue) {
  if (_reactiveProxies.has(value))
    return _reactiveProxies.get(value)! as ReactiveProxy<TValue>;

  const effects: ReactiveEffectMap<TValue> = {};

  let dispose: () => TValue;

  const track = (key: keyof TValue) => {
    const effect = pinnedEffect();

    if (effect && effect.engaged)
      (effects[key] ??= new Set()).add(effect);
  };

  const trigger = (key: keyof TValue) => {
    if (!effects[key])
      return;

    for (const effect of effects[key]) {
      if (effect.engaged)
        effect[EFFECT_TRIGGER]();
      else
        effects[key].delete(effect);
    }
  };

  for (const key in value) {
    if (value[key] && typeof value[key] == 'object')
      value[key] = reactive(value[key] as object) as TValue[Extract<keyof TValue, string>];
  }

  const { proxy, revoke } = Proxy.revocable(value, {
    get: (target, key, reciever) => {
      switch (key) {
        case REACTIVE_PROXY_EFFECTS:
          return effects;
        case REACTIVE_PROXY_DISPOSE: {
          return (dispose ??= () => {
            for (const otherKey in effects)
              delete effects[otherKey];

            for (const otherKey in target) {
              if (target[otherKey] && typeof target[otherKey] == 'object')
                (target as any)[key] = (target as any)[otherKey][REACTIVE_PROXY_DISPOSE]();
            }

            _reactiveProxies.delete(target);
            revoke();

            return target;
          });
        }
        case REACTIVE_PROXY_TARGET:
          return target;
        default:
          if (key in target)
            track(key as keyof TValue);

          return Reflect.get(target, key, reciever);
      }
    },
    set: (target, key, value, reciever) => {
      switch (key) {
        case REACTIVE_PROXY_EFFECTS:
        case REACTIVE_PROXY_DISPOSE:
        case REACTIVE_PROXY_TARGET:
          return false;
        default:
          value = value && typeof value == 'object' ? reactive(value) : value;

          if (Reflect.get(target, key, reciever) !== value) {
            Reflect.set(target, key, value, reciever);
            trigger(key as keyof TValue);
          }

          return true;
      }
    },
    deleteProperty: (target, key) => {
      switch (key) {
        case REACTIVE_PROXY_EFFECTS:
        case REACTIVE_PROXY_DISPOSE:
        case REACTIVE_PROXY_TARGET:
          return false;
        default:
          delete effects[key as keyof TValue];

          Reflect.deleteProperty(target, key);

          return true;
      }
    }
  });

  _reactiveProxies.set(value, proxy as ReactiveProxy<TValue>);

  return proxy;
}
