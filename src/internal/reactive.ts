import { Signal } from "#reactivity";

// One signal per key, per object, created the first time the key is read. The values themselves stay
// in the object; the signals only carry who read a key and when it changed.
const KEY_SIGNALS = new WeakMap<object, Map<PropertyKey, Signal<unknown>>>();

// One signal per object for its set of keys, so `in`, `Object.keys` and loops hear about added or
// deleted keys.
const SHAPE_SIGNALS = new WeakMap<object, Signal<number>>();

const PROXIES = new WeakMap<object, object>();
const REACTIVES = new WeakSet<object>();

function isPlainObject(value: unknown): value is object {
  if(typeof value != "object" || value == null)
    return false;

  const prototype: unknown = Object.getPrototypeOf(value);

  return prototype === Object.prototype || prototype === null;
}

// A proxy built from `target` is a `TValue` too; this lets the cache hand it back typed, without a cast.
function isProxyOf<TValue extends object>(target: TValue, value: object): value is TValue {
  return PROXIES.get(target) === value;
}

function keySignal(target: object, key: string | number) {
  let signals = KEY_SIGNALS.get(target);

  if(!signals) {
    signals = new Map();
    KEY_SIGNALS.set(target, signals);
  }

  let signal = signals.get(key);

  if(!signal) {
    signal = new Signal<unknown>(Reflect.get(target, key));
    signals.set(key, signal);
  }

  return signal;
}

function shapeSignal(target: object) {
  let signal = SHAPE_SIGNALS.get(target);

  if(!signal) {
    signal = new Signal(0);
    SHAPE_SIGNALS.set(target, signal);
  }

  return signal;
}

// A reactive view of a plain object: reading a key tracks it, writing it notifies whoever read it.
// Nested plain objects are made reactive as they're read. The same object always gives the same proxy.
// Arrays, Maps and Sets need their own handling and arrive with m-for (R7).
export function reactive<TValue extends object>(target: TValue): TValue {
  if(REACTIVES.has(target))
    return target;

  if(!isPlainObject(target))
    throw new Error("Only plain objects can be made reactive for now; arrays, Maps and Sets come with m-for (R7).");

  const existing = PROXIES.get(target);

  if(existing && isProxyOf(target, existing))
    return existing;

  const proxy = new Proxy(target, {
    get(target, key, receiver) {
      const value = Reflect.get(target, key, receiver);

      if(typeof key == "symbol")
        return value;

      keySignal(target, key).value;

      return isPlainObject(value) ? reactive(value) : value;
    },
    has(target, key) {
      if(typeof key != "symbol")
        keySignal(target, key).value;

      return Reflect.has(target, key);
    },
    ownKeys(target) {
      shapeSignal(target).value;

      return Reflect.ownKeys(target);
    },
    set(target, key, value, receiver) {
      const added = !Object.hasOwn(target, key);
      const result = Reflect.set(target, key, value, receiver);

      if(typeof key != "symbol") {
        const signal = KEY_SIGNALS.get(target)?.get(key);

        if(signal)
          signal.value = value;

        if(added)
          shapeSignal(target).value++;
      }

      return result;
    },
    deleteProperty(target, key) {
      const existed = Object.hasOwn(target, key);
      const result = Reflect.deleteProperty(target, key);

      if(existed && typeof key != "symbol") {
        const signal = KEY_SIGNALS.get(target)?.get(key);

        if(signal)
          signal.value = undefined;

        shapeSignal(target).value++;
      }

      return result;
    },
  });

  PROXIES.set(target, proxy);
  REACTIVES.add(proxy);

  return proxy;
}

export function isReactive(value: unknown): boolean {
  return typeof value == "object" && value != null && REACTIVES.has(value);
}

// What `ref` stores: plain objects become reactive, anything else is kept as it is.
export function toReactive<TValue>(value: TValue): TValue {
  return typeof value == "object" && value != null && isPlainObject(value)
    ? reactive(value)
    : value;
}
