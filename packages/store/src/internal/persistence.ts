import { Signal } from "@mana-js/reactivity";
import type { StoreBindings, StorePersistence, StoreStorage } from "#store";

// Where a persisted store keeps its state: localStorage (the default) or sessionStorage by name, or any
// object with getItem() and setItem(). Null when the browser has no such storage (or refuses it).
export function resolveStorage(storage: StorePersistence<StoreBindings>["storage"] = "local"): StoreStorage | null {
  if(typeof storage != "string")
    return storage;

  try {
    return storage == "session" ? window.sessionStorage : window.localStorage;
  } catch {
    return null;
  }
}

// The first value inside `value` that JSON can't keep as it is (a Map, a Set, a Date, another class's
// instance), with where it is, or null when there's none.
export function findUnserializable(value: unknown, path: string, seen = new Set<unknown>()): string | null {
  if(typeof value != "object" || value == null || seen.has(value))
    return null;

  seen.add(value);

  if(value instanceof Map || value instanceof Set || value instanceof Date)
    return `${path} (a ${value.constructor.name})`;

  const prototype: unknown = Object.getPrototypeOf(value);

  if(!Array.isArray(value) && prototype !== Object.prototype && prototype !== null)
    return `${path} (an instance of a class)`;

  for(const key of Object.keys(value)) {
    const found = findUnserializable(Reflect.get(value, key), Array.isArray(value) ? `${path}[${key}]` : `${path}.${key}`, seen);

    if(found)
      return found;
  }

  return null;
}

// Puts a saved value back into a binding, and says whether it fitted: a ref is set; a reactive object,
// array, Map or Set keeps its identity (the store's setup holds it) and has its contents replaced by
// saved contents of the same kind.
export function restoreBinding(binding: unknown, saved: unknown): boolean {
  if(binding instanceof Signal) {
    binding.value = saved;

    return true;
  }

  if(Array.isArray(binding) && Array.isArray(saved)) {
    binding.splice(0, binding.length, ...saved);

    return true;
  }

  if(binding instanceof Map && saved instanceof Map) {
    binding.clear();
    saved.forEach((value: unknown, key: unknown) => binding.set(key, value));

    return true;
  }

  if(binding instanceof Set && saved instanceof Set) {
    binding.clear();
    saved.forEach((value: unknown) => binding.add(value));

    return true;
  }

  if(isPlain(binding) && isPlain(saved)) {
    for(const key of Object.keys(binding)) {
      if(!Object.hasOwn(saved, key))
        Reflect.deleteProperty(binding, key);
    }

    Object.assign(binding, saved);

    return true;
  }

  return false;
}

function isPlain(value: unknown): value is object {
  return typeof value == "object" && value != null && !Array.isArray(value) && !(value instanceof Map) && !(value instanceof Set);
}
