import { pinnedEffect, RUN_EFFECT } from '#internal/effect';
import { getProxy, setProxy, REACTIVE_TARGET, isProxy } from '#internal/reactive';
import type { ComputeGetter, ComputeOptions, EffectCallback, Reactive } from '#reactivity';
import Computed from '#reactivity/Computed';
import Effect from '#reactivity/Effect';
import Ref from '#reactivity/Ref';
import Signal from '#reactivity/Signal';

export function computed<TValue>(compute: ComputeGetter<TValue>): Computed<TValue>;
export function computed<TValue>(options: ComputeOptions<TValue>): Computed<TValue>;
export function computed<TValue>(computeOrOptions: ComputeGetter<TValue> | ComputeOptions<TValue>): Computed<TValue> {
  return typeof computeOrOptions == 'function'
    ? new Computed(computeOrOptions)
    : new Computed(computeOrOptions);
}

export function effect(callback: EffectCallback, lazy: boolean = false): Effect {
  return new Effect(callback, lazy);
}

export function reactive<const TValue extends object>(value: TValue): Reactive<TValue> {
  let proxy: Reactive<TValue> | null = getProxy(value);

  if (!proxy) {
    const itemEffects: Map<any, Set<Effect>> = new Map;
    const propertyEffects: Record<PropertyKey, Set<Effect>> = {};

    const track = (key: PropertyKey): void => {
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

    const trigger = (key: PropertyKey): void => {
      if (!Object.hasOwn(propertyEffects, key))
        return;

      for (const effect of propertyEffects[key]) {
        if (effect.isActive)
          effect[RUN_EFFECT]();
        else
          propertyEffects[key].delete(effect);
      }
    };

    const triggerItem = (key: any): void => {
      if (!itemEffects.has(key))
        return;

      const effects = itemEffects.get(key)!;

      for (const effect of effects) {
        if (effect.isActive)
          effect[RUN_EFFECT]();
        else
          effects.delete(effect);
      }
    };

    const ARRAY_OPTIONS = {
      copyWithin<TValue>(this: TValue[], target: number, start: number, end?: number): TValue[] {
        const old = [...this];
        const result = this.copyWithin(target, start, end);

        for (let index = 0; index < this.length; index++) {
          if (old[index] !== this[index])
            trigger(index);
        }

        return result;
      },
      fill<TValue>(this: TValue[], value: TValue, start?: number, end?: number): TValue[] {
        const old = [...this];
        const result = this.fill(value, start, end);

        for (let index = 0; index < this.length; index++) {
          if (old[index] !== this[index])
            trigger(index);
        }

        return result;
      },
      pop<TValue>(this: Array<TValue>): TValue | undefined {
        const length = this.length;
        const result = this.pop();

        if (length != this.length) {
          trigger(this.length);
          trigger('length');

          delete propertyEffects[this.length];
        }

        return result;
      },
      push<TValue>(this: TValue[], ...items: TValue[]): number {
        const length = this.length;
        const result = this.push(...items);

        if (items.length)
          trigger('length');

        for (let index = 0; index < items.length; index++) {
          track(length + index);
          trigger(length + index);
        }

        return result;
      },
      reverse<TValue>(this: TValue[]): TValue[] {
        const old = [...this];
        const result = this.reverse();

        for (let index = 0; index < old.length; index++) {
          if (old[index] !== this[index])
            trigger(index);
        }

        return result;
      },
      shift<TValue>(this: TValue[]): TValue | undefined {
        const length = this.length;
        const result = this.shift();

        if (length != this.length) {
          trigger(this.length);
          trigger('length');

          delete propertyEffects[this.length];

          for (let index = 0; index < this.length; index++) {
            if (this[index] !== (index <= 0 ? result : this[index - 1]))
              trigger(index);
          }
        }

        return result;
      },
      sort<TValue>(this: TValue[], compareFn?: (a: TValue, b: TValue) => number): TValue[] {
        const old = [...this];
        const result = this.sort(compareFn);

        for (let index = 0; index < old.length; index++) {
          if (old[index] !== this[index])
            trigger(index);
        }

        return result;
      },
      splice<TValue>(this: TValue[], start: number, deleteCount?: number, ...items: TValue[]): TValue[] {
        const length = this.length;
        const difference = items.length - (deleteCount ?? (length - start));
        const old = this.slice(0, length + difference);
        const result = this.splice(start, deleteCount as number, ...items);

        if (difference)
          trigger('length');

        for (let index = 0; index < Math.max(length, this.length); index++) {
          if (index >= length)
            track(index);

          if (index < old.length && this[index] !== old[index] || index >= length || index >= this.length)
            trigger(index);

          if (index >= this.length)
            delete propertyEffects[index];
        }

        return result;
      },
      unshift<TValue>(this: TValue[], ...items: TValue[]): number {
        const length = this.length;
        const result = this.unshift(...items);

        if (items.length) {
          trigger('length');

          for (let index = 0; index < this.length; index++) {
            if (index >= length)
              track(index);

            if (index < items.length || this[index] !== this[index - items.length])
              trigger(index);
          }
        }

        return result;
      },
    };

    const MAP_OPTIONS = {
      *entries<TKey, TValue>(this: Map<TKey, TValue>) {
        for (const [key, value] of this.entries()) {
          trackItem(key);

          yield [key, value];
        }
      },
      set<TKey, TValue>(this: Map<TKey, TValue>, key: TKey, value: TValue): Map<TKey, TValue> {
        if (this.has(key) && value === this.get(key))
          return this;

        trackItem(key);
        this.set(key, value);
        triggerItem(key);

        return this;
      },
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
        for (const value of this) {
          this.delete(value);
          triggerItem(value);
          itemEffects.delete(value);
        }
      },
      delete<TValue>(this: Set<TValue>, value: TValue): boolean {
        if (!this.has(value))
          return false;

        const result = this.delete(value);

        triggerItem(value);
        itemEffects.delete(value);

        return result;
      },
      *entries<TValue>(this: Set<TValue>) {
        for (const [key, value] of this.entries()) {
          trackItem(value);

          yield [key, value];
        }
      },
      forEach<TValue>(this: Set<TValue>, callback: (value: TValue, value2: TValue, set: Set<TValue>) => void, thisArg?: any): void {
        return this.forEach((value, ...args) => {
          trackItem(value);
          callback.call(thisArg, value, ...args);
        }, thisArg);
      },
      *values<TValue>(this: Set<TValue>) {
        for (const value of this.values()) {
          trackItem(value);

          yield value;
        }
      }
    };

    proxy = new Proxy(value, {
      has: (target, key) => {
        if (key == REACTIVE_TARGET)
          return false;

        if (Object.hasOwn(target, key))
          track(key);

        return Reflect.has(target, key);
      },
      get: (target, key, receiver) => {
        if (key == REACTIVE_TARGET)
          return target;

        if (Object.hasOwn(target, key))
          track(key);

        if (Array.isArray(target) && Object.hasOwn(ARRAY_OPTIONS, key) && (target as any)[key] == (Array.prototype as any)[key])
          return ARRAY_OPTIONS[key as keyof typeof ARRAY_OPTIONS].bind(target);

        if (target instanceof Set && Object.hasOwn(SET_OPTIONS, key) && (target as any)[key] == (Set.prototype as any)[key])
          return SET_OPTIONS[key as keyof typeof SET_OPTIONS].bind(target);

        if (target instanceof Map && Object.hasOwn(MAP_OPTIONS, key) && (target as any)[key] == (Map.prototype as any)[key])
          return MAP_OPTIONS[key as keyof typeof MAP_OPTIONS].bind(target);

        const result = Reflect.get(target, key, receiver);

        return result instanceof Signal ? result.value
          : (typeof result == 'object' && result ? reactive(result) : result);
      },
      set: (target, key, value, receiver) => {
        if (key == REACTIVE_TARGET)
          return false;

        value = value instanceof Signal ? value.value
          : (typeof value == 'object' && value && isProxy(value) ? value[REACTIVE_TARGET] : value);

        const existing = (target as any)[key];

        if (existing instanceof Signal)
          return Reflect.set(existing, 'value', value);

        if (!Object.hasOwn(target, key))
          track(key);

        const result = Reflect.set(target, key, value, receiver);

        if (existing !== value)
          trigger(key);

        return result;
      },
      deleteProperty: (target, key) => {
        if (key == REACTIVE_TARGET)
          return false;

        const result = Reflect.deleteProperty(target, key);

        trigger(key);

        delete propertyEffects[key];

        return result;
      },
      ownKeys: (target) => {
        const keys = Reflect.ownKeys(target);

        for (const key of keys)
          track(key);

        return keys;
      },
    }) as Reactive<TValue>;

    setProxy(value, proxy);
  }

  return proxy as Reactive<TValue>;
}

export function ref<TValue>(value: TValue): Ref<TValue> {
  return new Ref(value);
}
