import { Reactive } from '#!';

export const REACTIVE_TARGET = Symbol('__target__');

const proxies = new WeakSet<Reactive<any>>();
const mappings = new WeakMap<any, Reactive<any>>();

export function getProxy<TValue extends object>(value: TValue | Reactive<TValue>): Reactive<TValue> | null {
  if (isProxy(value))
    return value as any;

  return (mappings.get(value) ?? null) as any;
}

export function isProxy(proxy: object) {
  return proxies.has(proxy as Reactive<any>);
}

export function setProxy<TValue extends object>(value: TValue, proxy: Reactive<TValue>) {
  if (mappings.has(value))
    throw new Error('Object is already reactive!');

  proxies.add(proxy);
  mappings.set(value, proxy);
}
