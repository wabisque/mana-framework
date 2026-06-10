import { Application } from '#core';
import { Computed, Effect, Ref, SignalListener, type SignalGetter } from '#reactivity';
import { type ComponentDefinition } from '#rendering';

export function createApp(options: ComponentDefinition): Application {
  return new Application(options);
}

export function computed<TValue>(getter: SignalGetter<TValue>): Computed<TValue> {
  return new Computed(getter);
}

export function effect(listener: SignalListener): Effect {
  return new Effect(listener);
}

export function ref<TValue>(value: TValue): Ref<TValue> {
  return new Ref(value);
}

export function isValidPropName(string: string): boolean {
  return /^[A-Za-z_$][A-Za-z\d_$]*(-[A-Za-z\d_$]+)*$/.test(toKebabCase(string));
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

export function toPascalCase(string: string): string {
  return string
    .replace(/^[a-z]/g, $0 => $0.toUpperCase())
    .replace(/[-_\s]+(.)?/g, (_, $1) => $1.toUpperCase());
}
