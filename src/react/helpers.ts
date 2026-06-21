import {
  EFFECT_TRIGGER,
  pinnedEffect,
  REACTIVE_PROXY_DISPOSE,
  REACTIVE_PROXY_EFFECTS,
  REACTIVE_PROXY_TARGET,
} from '#internal/react';
import {
  Computed,
  ComputeGetter,
  Effect,
  ReactiveDisposer,
  ReactiveEffectMap,
  ReactiveProxy,
  Ref,
  SignalListener,
} from '#react';

const _reactiveProxies: WeakMap<object, ReactiveProxy<any>> = new WeakMap();

export function computed<TValue>(getter: ComputeGetter<TValue>): Computed<TValue> {
  return new Computed(getter);
}

export function effect(listener: SignalListener, delayed?: boolean): Effect {
  return new Effect(listener, delayed);
}

export function ref<TValue>(value: TValue): Ref<TValue> {
  return new Ref(value);
}

export function reactive<TValue extends object>(value: TValue): TValue {
  if (_reactiveProxies.has(value))
    return _reactiveProxies.get(value)! as ReactiveProxy<TValue>;

  const effects: ReactiveEffectMap<TValue> = {};

  let dispose: ReactiveDisposer;

  const track: (key: keyof TValue) => void = key => {
    const effect = pinnedEffect();

    if (effect && effect.engaged)
      (effects[key] ??= new Set()).add(effect);
  };

  const trigger: (key: keyof TValue) => void = key => {
    if (!effects[key])
      return;

    for (const effect of effects[key]) {
      if (effect.engaged)
        effect[EFFECT_TRIGGER]();
      else
        effects[key].delete(effect);
    }
  };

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
                _reactiveProxies.get(target[otherKey])?.[REACTIVE_PROXY_DISPOSE]();
            }

            _reactiveProxies.delete(target);
            revoke();
          });
        }
        case REACTIVE_PROXY_TARGET:
          return target;
        default:
          if (key in target)
            track(key as keyof TValue);

          const value: any = Reflect.get(target, key, reciever);

          return value && typeof value == 'object' ? reactive(value) : value;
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

          return Reflect.deleteProperty(target, key);
      }
    }
  });

  _reactiveProxies.set(value, proxy as ReactiveProxy<TValue>);

  return proxy;
}
