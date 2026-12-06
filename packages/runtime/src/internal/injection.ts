import { currentScope } from "@mana-js/reactivity/internal/tracking";
import { DEVELOPMENT } from "@mana-js/shared/mode";
import type { InjectionKey, InjectionName, ManaInjections } from "#core";

// Makes a key for provide() and inject(). The value's type travels with the key, so inject() gives back
// what provide() was given without a cast: `const USER = injectionKey<Ref<User | null>>("user")`.
// Each key keeps its values itself, one per scope that provides it.
export function injectionKey<T>(description: string): InjectionKey<T> {
  return { description, values: new WeakMap() };
}

// The key a name stands for (C20): one per name, made the first time it's used.
const NAMED = new Map<string, InjectionKey<unknown>>();

function keyOf<T>(key: InjectionKey<T> | string): InjectionKey<T> | InjectionKey<unknown> {
  if(typeof key != "string")
    return key;

  const named = NAMED.get(key) ?? injectionKey<unknown>(key);

  NAMED.set(key, named);

  return named;
}

// Makes `value` available to everything created under the current scope: a component's template and
// every component inside it, at any depth (C6). Called in setup(), or on the app (`app.provide()`), for
// the whole app. Providing the same key again under one scope replaces the value. A name works as a key
// does (C20): `provide("theme", theme)`, typed by ManaInjections.
export function provide<TName extends InjectionName>(key: TName, value: ManaInjections[TName]): void;
export function provide<T>(key: InjectionKey<T>, value: T): void;
export function provide(key: InjectionKey<unknown> | string, value: unknown) {
  provideValue(key, value);
}

// provide(), for a key or a name, typed or not: what app.provide() calls too.
export function provideValue(key: InjectionKey<unknown> | string, value: unknown) {
  const scope = currentScope();
  const resolved = keyOf(key);

  if(!scope) {
    if(DEVELOPMENT)
      console.warn(`[mana] provide("${resolved.description}") only works in setup() or on the app.`);

    return;
  }

  resolved.values.set(scope, value);
}

// The value the nearest provider gave `key`: the current scope first (so a component sees what it has
// provided itself), then each scope it was created in, up to the app. Nothing provided gives the fallback,
// or undefined with a warning when there isn't one.
export function inject<TName extends InjectionName>(key: TName): ManaInjections[TName] | undefined;
export function inject<TName extends InjectionName, TFallback>(key: TName, fallback: TFallback): ManaInjections[TName] | TFallback;
export function inject<T>(key: InjectionKey<T>): T | undefined;
export function inject<T, TFallback>(key: InjectionKey<T>, fallback: TFallback): T | TFallback;
export function inject(key: InjectionKey<unknown> | string, ...fallback: [unknown] | []): unknown {
  const start = currentScope();
  const resolved = keyOf(key);

  if(DEVELOPMENT && !start)
    console.warn(`[mana] inject("${resolved.description}") only works in setup().`);

  for(let scope = start; scope; scope = scope.parent) {
    if(resolved.values.has(scope))
      return resolved.values.get(scope);
  }

  if(DEVELOPMENT && !fallback.length)
    console.warn(`[mana] Nothing provides "${resolved.description}".`);

  return fallback[0];
}
