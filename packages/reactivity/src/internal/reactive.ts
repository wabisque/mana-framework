import { isMember, setOf } from "@mana-js/shared";
import { DEVELOPMENT } from "@mana-js/shared/mode";
import { batch, untrack } from "#internal/tracking";
import type { DeepReadonly } from "#reactivity";
import { Signal } from "#reactivity";

// One signal per key, per object or array, created the first time the key is read. The values themselves
// stay in the object; the signals only carry who read a key and when it changed.
const KEY_SIGNALS = new WeakMap<object, Map<PropertyKey, Signal<unknown>>>();

// One counter per object, array, Map or Set for its set of keys (and, for a Map or Set, its entries), so
// `in`, `Object.keys`, `size` and loops hear about added or deleted keys.
const SHAPE_SIGNALS = new WeakMap<object, Signal<number>>();

// One counter per Map or Set entry, by key: `get(key)` and `has(key)` hear when that entry changes.
const ENTRY_SIGNALS = new WeakMap<object, Map<unknown, Signal<number>>>();

const PROXIES = new WeakMap<object, object>();
const RAWS = new WeakMap<object, object>();

// Read-only views, by what they're a view of, and the views themselves, so a view isn't wrapped twice.
const READONLY_VIEWS = new WeakMap<object, object>();
const READONLY_SET = new WeakSet<object>();

// The Map and Set methods that write; a read-only view's versions only warn.
const COLLECTION_WRITERS = setOf([
  "add",
  "clear",
  "delete",
  "set",
]);

// Array methods that write: they run untracked (`push` reads `length`, and an effect that pushes mustn't
// depend on what it changes) and in one batch, so whoever read the array runs once, afterwards.
const ARRAY_WRITERS = setOf([
  "copyWithin",
  "fill",
  "pop",
  "push",
  "reverse",
  "shift",
  "sort",
  "splice",
  "unshift",
]);

// Array methods that compare by identity. The array's items are read through proxies, so a raw object
// isn't found among them; a miss is tried again on the raw array, as Vue does.
const ARRAY_SEARCHES = setOf([
  "includes",
  "indexOf",
  "lastIndexOf",
]);

function isPlainObject(value: unknown): value is object {
  if(typeof value != "object" || value == null)
    return false;

  const prototype: unknown = Object.getPrototypeOf(value);

  return prototype === Object.prototype || prototype === null;
}

// What reactive() takes: plain objects, arrays, Maps and Sets.
function isReactable(value: unknown): value is object {
  return Array.isArray(value) || value instanceof Map || value instanceof Set || isPlainObject(value);
}

// A proxy built from `target` is a `TValue` too; this lets the cache hand it back typed, without a cast.
function isProxyOf<TValue extends object>(target: TValue, value: object): value is TValue {
  return PROXIES.get(target) === value;
}

// Likewise, the raw object behind a proxy is the proxy's type.
function isRawOf<TValue extends object>(proxy: TValue, value: object): value is TValue {
  return RAWS.get(proxy) === value;
}

function keySignal(target: object, key: PropertyKey) {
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

function entrySignal(target: object, key: unknown) {
  let signals = ENTRY_SIGNALS.get(target);

  if(!signals) {
    signals = new Map();
    ENTRY_SIGNALS.set(target, signals);
  }

  let signal = signals.get(key);

  if(!signal) {
    signal = new Signal(0);
    signals.set(key, signal);
  }

  return signal;
}

// Tells whoever read a key that it changed: its signal takes the new value.
function changeKey(target: object, key: PropertyKey, value: unknown) {
  const signal = KEY_SIGNALS.get(target)?.get(key);

  if(signal)
    signal.value = value;
}

// A plain object or an array. Reading a key tracks it, writing it notifies whoever read it, and nested
// objects, arrays, Maps and Sets are made reactive as they're read. For an array, a write that changes
// its length (`items[5] = x`, `items.length = 0`) tells whoever read `length` and the indices it removed.
function objectProxy<TValue extends object>(target: TValue) {
  return new Proxy(target, {
    get(target, key, receiver) {
      if(Array.isArray(target) && typeof key == "string" && (isMember(ARRAY_WRITERS, key) || isMember(ARRAY_SEARCHES, key))) {
        const method: unknown = Reflect.get(Array.prototype, key);

        if(typeof method == "function")
          return isMember(ARRAY_WRITERS, key)
            ? (...args: unknown[]) => batch(() => untrack(() => Reflect.apply(method, receiver, args)))
            : (...args: unknown[]) => {
              const result: unknown = Reflect.apply(method, receiver, args);

              return result === false || result === -1
                ? Reflect.apply(method, target, args.map(toRaw))
                : result;
            };
      }

      const value = Reflect.get(target, key, receiver);

      if(typeof key == "symbol")
        return value;

      keySignal(target, key).value;

      return toReactive(value);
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
    // What's stored is the raw value, so a reactive array that's reordered (`reverse()` reads its items
    // through the proxy and writes them back) doesn't end up holding proxies.
    set(target, key, next, receiver) {
      const value = toRaw(next);
      const added = !Object.hasOwn(target, key);
      const length = Array.isArray(target) ? target.length : 0;
      const result = Reflect.set(target, key, value, receiver);

      if(typeof key == "symbol")
        return result;

      batch(() => {
        changeKey(target, key, value);

        if(added)
          shapeSignal(target).value++;

        if(!Array.isArray(target) || target.length == length)
          return;

        changeKey(target, "length", target.length);

        // A shorter array has lost its last items.
        for(let index = target.length; index < length; index++)
          changeKey(target, String(index), undefined);

        shapeSignal(target).value++;
      });

      return result;
    },
    deleteProperty(target, key) {
      const existed = Object.hasOwn(target, key);
      const result = Reflect.deleteProperty(target, key);

      if(existed && typeof key != "symbol") {
        batch(() => {
          changeKey(target, key, undefined);
          shapeSignal(target).value++;
        });
      }

      return result;
    },
  });
}

// A Map or a Set. Their entries live in internal slots a proxy can't see, so every method is replaced by
// one that works on the real collection and does the tracking: `get` and `has` track their key, `size`
// and every way of looping track the whole collection, and writes notify both. Values (and Set items)
// come out reactive.
function collectionProxy<TValue extends Map<unknown, unknown> | Set<unknown>>(target: TValue) {
  const touch = (key: unknown) => batch(() => {
    entrySignal(target, key).value++;
    shapeSignal(target).value++;
  });
  const entries = () => {
    shapeSignal(target).value;

    return target instanceof Map
      ? Array.from(target, ([key, value]): [unknown, unknown] => [toReactive(key), toReactive(value)])
      : Array.from(target, (value): [unknown, unknown] => [toReactive(value), toReactive(value)]);
  };
  const methods: Record<PropertyKey, unknown> = {
    get(key: unknown) {
      entrySignal(target, toRaw(key)).value;

      return target instanceof Map ? toReactive(target.get(toRaw(key))) : undefined;
    },
    has(key: unknown) {
      entrySignal(target, toRaw(key)).value;

      return target.has(toRaw(key));
    },
    set(key: unknown, value: unknown) {
      if(target instanceof Map) {
        const raw = toRaw(key);
        const stored = toRaw(value);
        const changed = !target.has(raw) || !Object.is(target.get(raw), stored);

        target.set(raw, stored);

        if(changed)
          touch(raw);
      }

      return proxy;
    },
    add(value: unknown) {
      const raw = toRaw(value);

      if(target instanceof Set && !target.has(raw)) {
        target.add(raw);
        touch(raw);
      }

      return proxy;
    },
    delete(key: unknown) {
      const raw = toRaw(key);
      const deleted = target.delete(raw);

      if(deleted)
        touch(raw);

      return deleted;
    },
    clear() {
      const keys = [...target.keys()];

      target.clear();

      batch(() => keys.forEach(touch));
    },
    forEach(callback: (value: unknown, key: unknown, collection: unknown) => void, self?: unknown) {
      for(const [key, value] of entries())
        Reflect.apply(callback, self, [value, key, proxy]);
    },
    keys() {
      return entries().map(([key]) => key).values();
    },
    values() {
      return entries().map(([, value]) => value).values();
    },
    entries() {
      return entries().values();
    },
    [Symbol.iterator]() {
      return target instanceof Map
        ? entries().values()
        : entries().map(([, value]) => value).values();
    },
  };
  const proxy = new Proxy(target, {
    get(target, key) {
      if(key == "size") {
        shapeSignal(target).value;

        return target.size;
      }

      if(Object.hasOwn(methods, key))
        return methods[key];

      return Reflect.get(target, key, target);
    },
  });

  return proxy;
}

// A reactive view of a plain object, an array, a Map or a Set (R3, R7). The same object always gives the
// same proxy, and a proxy passed in comes back as it is.
export function reactive<TValue extends object>(target: TValue): TValue {
  if(RAWS.has(target))
    return target;

  const existing = PROXIES.get(target);

  if(existing && isProxyOf(target, existing))
    return existing;

  if(!isReactable(target))
    throw new Error("Only plain objects, arrays, Maps and Sets can be made reactive.");

  const proxy = target instanceof Map || target instanceof Set
    ? collectionProxy(target)
    : objectProxy(target);

  PROXIES.set(target, proxy);
  RAWS.set(proxy, target);

  return proxy;
}

export function isReactive(value: unknown): boolean {
  return typeof value == "object" && value != null && RAWS.has(value);
}

// The object behind a reactive proxy, or the value itself.
export function toRaw<TValue>(value: TValue): TValue {
  if(typeof value != "object" || value == null)
    return value;

  const raw = RAWS.get(value);

  return raw && isRawOf(value, raw) ? raw : value;
}

// What `ref` stores, and what a reactive object hands out: plain objects, arrays, Maps and Sets become
// reactive; anything else is kept as it is.
export function toReactive<TValue>(value: TValue): TValue {
  return isReactable(value) ? reactive(value) : value;
}

// A read-only view of a plain object, an array, a Map or a Set, usually a reactive one (a store's state, as
// seen from outside the store). Reading goes through to it, so it's tracked as usual, and what's read is
// read-only too, all the way down; writing warns and changes nothing. The same object always gives the
// same view. Anything else (a primitive, a Date, a class instance) comes back as it is.
export function readonly<TValue>(target: TValue): DeepReadonly<TValue>;
export function readonly(target: unknown): unknown {
  if(!isReactable(target) || READONLY_SET.has(target))
    return target;

  const existing = READONLY_VIEWS.get(target);

  if(existing)
    return existing;

  const view = target instanceof Map || target instanceof Set
    ? readonlyCollection(target)
    : readonlyObject(target);

  READONLY_VIEWS.set(target, view);
  READONLY_SET.add(view);

  return view;
}

export function isReadonly(value: unknown): boolean {
  return typeof value == "object" && value != null && READONLY_SET.has(value);
}

function warnReadonly(key: PropertyKey) {
  if(DEVELOPMENT)
    console.warn(`[mana] "${String(key)}" is read-only here, so it wasn't changed.`);
}

// An object or an array: reads go through (and come out read-only), writes and deletes warn, and so do an
// array's writing methods (`push`, `splice`, …), once each.
function readonlyObject(target: object) {
  return new Proxy(target, {
    get(target, key, receiver) {
      if(Array.isArray(target) && typeof key == "string" && isMember(ARRAY_WRITERS, key))
        return () => warnReadonly(key);

      return readonly(Reflect.get(target, key, receiver));
    },
    set(_, key) {
      warnReadonly(key);

      return true;
    },
    deleteProperty(_, key) {
      warnReadonly(key);

      return true;
    },
  });
}

// A Map or a Set: the reading methods work on the collection and hand out read-only values (and keys, and
// items), looping included; the writing ones warn.
function readonlyCollection(target: Map<unknown, unknown> | Set<unknown>) {
  const view: object = new Proxy(target, {
    get(target, key) {
      if(typeof key == "string" && isMember(COLLECTION_WRITERS, key))
        return () => {
          warnReadonly(key);

          return key == "delete" ? false : key == "clear" ? undefined : view;
        };

      switch(key) {
        case "size":
          return Reflect.get(target, "size", target);
        case "get":
          return (item: unknown) => readonly(target instanceof Map ? target.get(item) : undefined);
        case "forEach":
          return (callback: (value: unknown, key: unknown, collection: object) => void) => {
            target.forEach((value: unknown, key: unknown) => callback(readonly(value), readonly(key), view));
          };
        case "keys":
          return () => readonlyItems(target.keys());
        case "values":
          return () => readonlyItems(target.values());
        case "entries":
          return () => readonlyEntries(target.entries());
        case Symbol.iterator:
          return target instanceof Map
            ? () => readonlyEntries(target.entries())
            : () => readonlyItems(target.values());
      }

      const value: unknown = Reflect.get(target, key, target);

      return typeof value == "function"
        ? (...args: unknown[]) => readonly(Reflect.apply(value, target, args))
        : readonly(value);
    },
  });

  return view;
}

function* readonlyItems(items: Iterable<unknown>) {
  for(const item of items)
    yield readonly(item);
}

function* readonlyEntries(entries: Iterable<[unknown, unknown]>) {
  for(const [key, value] of entries)
    yield [readonly(key), readonly(value)];
}

// Reads everything reachable from `value` (properties, items, Map and Set entries, at any depth), so the
// current effect depends on all of it: a store's $subscribe() hears about a change anywhere in its state.
export function traverse(value: unknown, seen = new Set<unknown>()) {
  if(typeof value != "object" || value == null || seen.has(value))
    return;

  seen.add(value);

  if(value instanceof Map || value instanceof Set) {
    value.forEach((item: unknown, key: unknown) => {
      traverse(key, seen);
      traverse(item, seen);
    });

    return;
  }

  for(const key of Object.keys(value))
    traverse(Reflect.get(value, key), seen);
}
