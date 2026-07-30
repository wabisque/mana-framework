import { pinnedEffect, RUN } from '#internal/effect';
import { getProxy, setProxy, REACTIVE_TARGET } from '#internal/reactive';
import type { EffectCallback, Reactive } from '#reactivity';
import Effect from '#reactivity/Effect';
import Ref from '#reactivity/Ref';

export function effect(callback: EffectCallback, lazy: boolean = false): Effect {
  return new Effect(callback, lazy);
}

export function reactive<TValue extends object>(value: TValue): TValue {
  let proxy: Reactive<TValue> | null = getProxy(value);

  if (!proxy) {
    const itemEffects: Map<any, Set<Effect>> = new Map;
    const propertyEffects: Record<string | symbol, Set<Effect>> = {};

    const track = (key: string | symbol): void => {
      const effect = pinnedEffect();

      if (effect)
        (propertyEffects[key] ??= new Set()).add(effect);
    };

    const trackItem = (key: any): void => {
      const effect = pinnedEffect();

      if (effect) {
        if (!itemEffects.has(key))
          itemEffects.set(key, new Set);

        itemEffects.get(key)!.add(effect);
      }
    };

    const trigger = (key: string | symbol): void => {
      if (!Object.hasOwn(propertyEffects, key))
        return;

      for (const effect of propertyEffects[key]) {
        if (effect.active)
          effect[RUN]();
        else
          propertyEffects[key].delete(effect);
      }
    };

    const triggerItem = (key: any): void => {
      if (!itemEffects.has(key))
        return;

      const effects = itemEffects.get(key)!;

      for (const effect of effects) {
        if (effect.active)
          effect[RUN]();
        else
          effects.delete(effect);
      }
    };

    const MAP_OPTIONS = {
      set<TKey, TValue>(this: Map<TKey, TValue>, key: TKey, value: TValue): Map<TKey, TValue> {
        // TODO: This will be fully implemented later.
        return this.set(key, value);
      }
    };

    const SET_OPTIONS = {
      add<TValue>(this: Set<TValue>, value: TValue): Set<TValue> {
        if (this.has(value))
          return this;

        trackItem(value);
        this.add(value);
        triggerItem(value);

        return this;
      },
      clear<TValue>(this: Set<TValue>): void {
        itemEffects.clear();
        this.clear();
      },
      forEach<TValue>(this: Set<TValue>, callback: (value: TValue, value2: TValue, set: Set<TValue>) => void, thisArg?: any): void {
        return this.forEach((value, ...args) => {
          trackItem(value);
          callback.call(thisArg, value, ...args);
        }, thisArg);
      },
      delete<TValue>(this: Set<TValue>, value: TValue): boolean {
        if (!this.has(value))
          return false;

        itemEffects.delete(value);

        return this.delete(value);
      },
      *entries<TValue>(this: Set<TValue>) {
        for (const [key, value] of this.entries()) {
          trackItem(value);

          yield [key, value];
        }
      }
    };

    proxy = new Proxy(value, {
      has: (target, key) => {
        if (key === REACTIVE_TARGET)
          return false;

        return Reflect.has(target, key);
      },
      get: (target, key, receiver) => {
        if (key === REACTIVE_TARGET)
          return target;

        if (Object.hasOwn(target, key))
          track(key);

        if (target instanceof Set) {
          if (Object.hasOwn(SET_OPTIONS, key) && (target as any)[key] === (Set.prototype as any)[key])
            return SET_OPTIONS[key as keyof typeof SET_OPTIONS].bind(target);
        }

        if (target instanceof Map) {
          if (Object.hasOwn(MAP_OPTIONS, key) && (target as any)[key] === (Map.prototype as any)[key])
            return MAP_OPTIONS[key as keyof typeof MAP_OPTIONS].bind(target);
        }

        const result = Reflect.get(target, key, receiver);

        return typeof result === 'object' && result ? reactive(result) : result;
      },
      set: (target, key, value, receiver) => {
        if (key === REACTIVE_TARGET)
          return false;

        if (Object.hasOwn(target, key)) {
          if (value === Reflect.get(target, key, receiver))
            return true;
        } else
          track(key);

        const result = Reflect.set(target, key, value, receiver);

        trigger(key);

        return result;
      },
      deleteProperty: (target, key) => {
        if (key === REACTIVE_TARGET)
          return false;

        delete propertyEffects[key];

        return Reflect.deleteProperty(target, key);
      },
    }) as Reactive<TValue>;

    setProxy(value, proxy);
  }

  return proxy;
}

export function ref<TValue>(value: TValue): Ref<TValue> {
  return new Ref(value);
}
