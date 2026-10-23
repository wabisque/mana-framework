import { Computed, Effect, Ref, Signal } from "#reactivity";

export function computed<TValue>(getter: () => TValue) {
  return new Computed(getter);
}

export function effect(callback: () => void) {
  return new Effect(callback);
}

// Whether a value is read through `.value`: a ref, a signal or a computed value. Templates unwrap these.
export function isRef(value: unknown): value is Computed<unknown> | Signal<unknown> {
  return value instanceof Signal || value instanceof Computed;
}

export function ref<TValue>(value: TValue) {
  return new Ref(value);
}
