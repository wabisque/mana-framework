import type { Effect, Reactive } from '#!';
import Signal from '#/Signal';
import { getProxy, isProxy, REACTIVE_TARGET, setProxy } from '#internal/reactive';
import { pinnedEffect, RUN_EFFECT } from '#internal/effect';

function generateArrayMethods(effects: Map<any, Set<Effect>>, track: (key: any) => void, trigger: (key: any) => void) {
  return {
    copyWithin<TValue>(this: TValue[], target: number, start: number, end?: number) {
      const old = [...this];
      const result = this.copyWithin(target, start, end);

      for (let index = 0; index < this.length; index++) {
        if (old[index] !== this[index])
          trigger(index);
      }

      return result;
    },
    fill<TValue>(this: TValue[], value: TValue, start?: number, end?: number) {
      const old = [...this];
      const result = this.fill(value, start, end);

      for (let index = 0; index < this.length; index++) {
        if (old[index] !== this[index])
          trigger(index);
      }

      return result;
    },
    pop<TValue>(this: Array<TValue>) {
      const length = this.length;
      const result = this.pop();

      if (length != this.length) {
        track('length');
        trigger(this.length);
        trigger('length');
        effects.delete(this.length);
      }

      return result;
    },
    push<TValue>(this: TValue[], ...items: TValue[]) {
      const length = this.length;
      const result = this.push(...items);

      if (items.length) {
        track('length');
        trigger('length');
      }

      for (let index = 0; index < items.length; index++) {
        track(length + index);
        trigger(length + index);
      }

      return result;
    },
    reverse<TValue>(this: TValue[]) {
      const old = [...this];
      const result = this.reverse();

      for (let index = 0; index < old.length; index++) {
        if (old[index] !== this[index])
          trigger(index);
      }

      return result;
    },
    shift<TValue>(this: TValue[]) {
      const length = this.length;
      const result = this.shift();

      if (length != this.length) {
        track('length');
        trigger(this.length);
        trigger('length');
        effects.delete(this.length);

        for (let index = 0; index < this.length; index++) {
          if (this[index] !== (index <= 0 ? result : this[index - 1]))
            trigger(index);
        }
      }

      return result;
    },
    sort<TValue>(this: TValue[], compareFn?: (a: TValue, b: TValue) => number) {
      const old = [...this];
      const result = this.sort(compareFn);

      for (let index = 0; index < old.length; index++) {
        if (old[index] !== this[index])
          trigger(index);
      }

      return result;
    },
    splice<TValue>(this: TValue[], start: number, deleteCount?: number, ...items: TValue[]) {
      const length = this.length;
      const difference = items.length - (deleteCount ?? (length - start));
      const old = this.slice(0, length + difference);
      const result = this.splice(start, deleteCount as number, ...items);

      if (difference) {
        track('length');
        trigger('length');
      }

      for (let index = 0; index < Math.max(length, this.length); index++) {
        if (index >= length)
          track(index);

        if (index < old.length && this[index] !== old[index] || index >= length || index >= this.length)
          trigger(index);

        if (index >= this.length)
          effects.delete(index);
      }

      return result;
    },
    unshift<TValue>(this: TValue[], ...items: TValue[]) {
      const length = this.length;
      const result = this.unshift(...items);

      if (items.length) {
        track('length');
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
}

function generateHandler<TValue extends object>(target: TValue, effects: Map<any, Set<Effect>>, track: (key: any) => void, trigger: (key: any) => void) {
  const methods = generateMethods(target, effects, track, trigger);

  return {
    has(target, key) {
      if (key == REACTIVE_TARGET)
        return true;

      if (Object.hasOwn(target, key))
        track(key);

      return Reflect.has(target, key);
    },
    get(target, key, receiver) {
      if (key == REACTIVE_TARGET)
        return target;

      if (Object.hasOwn(target, key))
        track(key);

      if (methods && Object.hasOwn(methods, key) && (target as any)[key] == target.constructor.prototype[key])
        return (methods[key as keyof typeof methods] as any).bind(target);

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
      effects.delete(key);

      return result;
    },
    ownKeys: (target) => {
      const keys = Reflect.ownKeys(target);

      for (const key of keys)
        track(key);

      return keys;
    },
  } satisfies ProxyHandler<TValue>;
}

function generateMapMethods(effects: Map<any, Set<Effect>>, track: (key: any) => void, trigger: (key: any) => void) {
  return {
    delete<TKey, TValue>(this: Map<TKey, TValue>, key: TKey) {
      if (!this.has(key))
        return false;

      track('size');

      const result = this.delete(key);

      trigger(key);
      trigger('size');
      effects.delete(key);

      return result;
    },
    *entries<TKey, TValue>(this: Map<TKey, TValue>) {
      track('size');

      for (const [key, value] of this.entries()) {
        track(key);

        yield [key, value];
      }
    },
    get<TKey, TValue>(this: Map<TKey, TValue>, key: TKey) {
      if (this.has(key))
        track(key);

      return this.get(key);
    },
    set<TKey, TValue>(this: Map<TKey, TValue>, key: TKey, value: TValue) {
      const exists = this.has(key);

      if (exists && value === this.get(key))
        return this;

      track(key);

      if (!exists)
        track('size');

      this.set(key, value);
      trigger(key);

      if (!exists)
        trigger('size');

      return this;
    },
  };
}

function generateMethods(target: any, effects: Map<any, Set<Effect>>, track: (key: any) => void, trigger: (key: any) => void) {
  return Array.isArray(target) ? generateArrayMethods(effects, track, trigger)
    : (target instanceof Map ? generateMapMethods(effects, track, trigger)
      : (target instanceof Set ? generateSetMethods(effects, track, trigger) : undefined));
}

function generateProxy<TValue extends object>(target: TValue) {
  function track(key: any) {
    const effect = pinnedEffect();

    if (effect) {
      if (!effects.has(key))
        effects.set(key, new Set);

      effects.get(key)!.add(effect);
    }
  }

  function trigger(key: any) {
    if (!effects.has(key))
      return;

    const set = effects.get(key)!;

    for (const effect of set) {
      if (!effect.isActive)
        set.delete(effect);
      else
        effect[RUN_EFFECT]();
    }
  }

  const effects = new Map<any, Set<Effect>>();
  const handler = generateHandler(target, effects, track, trigger);
  const proxy = new Proxy(target, handler) as Reactive<TValue>;

  setProxy(target, proxy);

  return proxy;
}

function generateSetMethods(effects: Map<any, Set<Effect>>, track: (key: any) => void, trigger: (key: any) => void) {
  return {
    add<TValue>(this: Set<TValue>, value: TValue) {
      if (this.has(value))
        return this;

      track('size');
      this.add(value);
      trigger('size');

      return this;
    },
    clear<TValue>(this: Set<TValue>) {
      if (!this.size)
        return;

      track('size');
      this.clear();
      trigger('size');
    },
    delete<TValue>(this: Set<TValue>, value: TValue) {
      if (!this.has(value))
        return false;

      track('size');

      const result = this.delete(value);

      trigger('size');

      return result;
    },
    *entries<TValue>(this: Set<TValue>) {
      track('size');

      return this.entries();
    },
    forEach<TValue>(this: Set<TValue>, callback: (value: TValue, value2: TValue, set: Set<TValue>) => void, thisArg?: any) {
      track('size');
      this.forEach(callback, thisArg);
    },
    *values<TValue>(this: Set<TValue>) {
      track('size');

      return this.values();
    }
  };
}

export function reactive<TValue extends object>(value: TValue | Reactive<TValue>) {
  let proxy = getProxy(value);

  if (!proxy)
    proxy = generateProxy(value as TValue);

  return proxy;
}
