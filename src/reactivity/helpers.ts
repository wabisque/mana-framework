import { Getter } from '#!';
import { dropped, pinned, REACTIVE_EFFECTS, REACTIVE_TARGET, TRIGGER_EFFECT } from '#internal/reactivity';
import Computed from './Computed.ts';
import Effect from './Effect.ts';
import Ref from './Ref.ts';
import { SignalListener } from './types.ts';

const REACTIVE_MAP = new WeakMap;

export function computed<TValue>(getter: Getter<TValue>): Computed<TValue> {
  return new Computed(getter);
}

export function effect(listener: SignalListener): Effect {
  return new Effect(listener);
}

export function reactive<TTarget extends object>(target: TTarget): TTarget {
  if (REACTIVE_MAP.has(target))
    return REACTIVE_MAP.get(target);

  const effects: Record<string | symbol, Set<Effect>> = {};

  for (const key in target) {
    if (target[key] && typeof target[key] == 'object')
      target[key] = reactive(target[key]);
  }

  const track = (key: string | symbol) => {
    const effect = pinned();

    if (effect)
      (effects[key] ??= new Set).add(effect);
  };

  const trigger = (key: string | symbol) => {
    for (const effect of effects[key]) {
      if (!dropped(effect))
        effect[TRIGGER_EFFECT]();
      else
        effects[key]?.delete(effect);
    }
  };

  const proxy = new Proxy(target, {
    has: (target, key) => Object.hasOwn(target, key) && key != REACTIVE_TARGET && key != REACTIVE_EFFECTS,
    get: (target, key) => {
      if (key == REACTIVE_TARGET)
        return target;

      if (key == REACTIVE_EFFECTS)
        return effects;

      if (Object.hasOwn(target, key))
        track(key);

      return (target as any)[key];
    },
    set: (target, key, value) => {
      if (key == REACTIVE_TARGET || key == REACTIVE_EFFECTS)
        return false;

      value = typeof value == 'object' && value ? reactive(value) : value;

      if ((target as any)[key] !== value) {
        (target as any)[key] = value;

        trigger(key);
      }

      return true;
    },
    deleteProperty: (target, key) => {
      if (key == REACTIVE_TARGET || key == REACTIVE_EFFECTS)
        return false;

      delete effects[key];

      return Reflect.deleteProperty(target, key);
    }
  });

  REACTIVE_MAP.set(target, proxy);

  return proxy;
}

export function ref<TValue>(value: TValue): Ref<TValue> {
  return new Ref(value);
}
