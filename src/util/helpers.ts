import type { Subscriber, Getter } from '#!';
import { Computed, Effect, Ref } from '#reactivity';

export function computed<TValue = any>(getter: Getter<TValue>): Computed<TValue> {
  return new Computed(getter);
}

export function effect(callback: Subscriber): Effect {
  return new Effect(callback);
}

export function ref<TValue = any>(value: TValue): Ref<TValue> {
  return new Ref(value);
}

export function toCamelCase(string: string): string {
  return string
    .replace(/^[A-Z]/g, $0 => $0.toLowerCase())
    .replace(/[-_\s]+(.)?/g, (_, $1) => $1.toUpperCase());
}

export function toKebabCase(string: string): string {
  return string
    .replace(/^[A-Z]/g, $0 => $0.toLowerCase())
    .replace(/[A-Z]/g, $0 => `-${$0.toLowerCase()}`)
    .replace(/[-_\s]+/g, '-');
}
