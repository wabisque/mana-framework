import { currentScope } from "@mana-js/reactivity/internal/tracking";
import { DEVELOPMENT } from "@mana-js/shared/mode";
import type { InjectionKey } from "#core";

// Makes a key for provide() and inject(). The value's type travels with the key, so inject() gives back
// what provide() was given without a cast: `const USER = injectionKey<Ref<User | null>>("user")`.
// Each key keeps its values itself, one per scope that provides it.
export function injectionKey<T>(description: string): InjectionKey<T> {
  return { description, values: new WeakMap() };
}

// Makes `value` available to everything created under the current scope: a component's template and
// every component inside it, at any depth (C6). Called in setup(), or on the app (`app.provide()`), for
// the whole app. Providing the same key again under one scope replaces the value.
export function provide<T>(key: InjectionKey<T>, value: T) {
  const scope = currentScope();

  if(!scope) {
    if(DEVELOPMENT)
      console.warn(`[mana] provide("${key.description}") only works in setup() or on the app.`);

    return;
  }

  key.values.set(scope, value);
}

// The value the nearest provider gave `key`: the current scope first (so a component sees what it has
// provided itself), then each scope it was created in, up to the app. Nothing provided gives the fallback,
// or undefined with a warning when there isn't one.
export function inject<T>(key: InjectionKey<T>): T | undefined;
export function inject<T, TFallback>(key: InjectionKey<T>, fallback: TFallback): T | TFallback;
export function inject<T>(key: InjectionKey<T>, ...fallback: [unknown] | []): unknown {
  const start = currentScope();

  if(DEVELOPMENT && !start)
    console.warn(`[mana] inject("${key.description}") only works in setup().`);

  for(let scope = start; scope; scope = scope.parent) {
    if(key.values.has(scope))
      return key.values.get(scope);
  }

  if(DEVELOPMENT && !fallback.length)
    console.warn(`[mana] Nothing provides "${key.description}".`);

  return fallback[0];
}
