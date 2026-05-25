import { ComponentOptions, SignalGetter, SignalSubscriber } from '#!';
import { Application } from '#core';
import { Computed, Effect, Ref } from '#reactivity';

export function computed<TValue>(getter: SignalGetter<TValue>): Computed<TValue> {
  return new Computed(getter);
}

export function createApp<TContext extends Object = any>(options: ComponentOptions<TContext>): Application<TContext> {
  return new Application<TContext>(options);

}

export function effect(subscriber: SignalSubscriber): Effect {
  return new Effect(subscriber);
}

export function ref<TValue>(value: TValue): Ref<TValue> {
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
