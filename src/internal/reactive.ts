import { Reactive } from '#reactivity';

const proxies: WeakMap<object, Reactive<object>> = new WeakMap;

export const TARGET = Symbol('Retrieves the actual target of a reactive proxy');

export function getProxy<TValue extends object>(value: TValue): Reactive<TValue> | null {
  let proxy = proxies.get(value);

  if (!proxy && TARGET in value)
    proxy = proxies.get(value[TARGET] as TValue);

  return (proxy as Reactive<TValue>) ?? null;
}

export function isProxy(value: object): boolean {
  return TARGET in value && proxies.has(value[TARGET] as any);
}

export function setProxy<TValue extends object>(value: TValue, proxy: Reactive<TValue>): void {
  proxies.set(value, proxy);
}
