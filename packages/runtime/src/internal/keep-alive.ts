import { DEVELOPMENT } from "@mana-js/shared/mode";
import type { Component } from "#core";
import type { KeepAliveKeptView } from "#renderer";

// A test for `include` or `exclude`: a function as it is, or names ("A, B", or an array of strings)
// matched against the component's name. Nothing gives no test; anything else warns and gives none.
export function keepAliveTest(value: unknown, label: string): ((component: Component) => boolean) | null {
  if(value == null)
    return null;

  if(typeof value == "function")
    return component => Boolean(value(component));

  const names = typeof value == "string"
    ? value.split(",").map(name => name.trim()).filter(Boolean)
    : Array.isArray(value) && value.every((name): name is string => typeof name == "string") ? value : null;

  if(names)
    return component => component.name != null && names.includes(component.name);

  if(DEVELOPMENT)
    console.warn(`[mana] <KeepAlive ${label}> takes component names ("A, B", or an array of strings) or a function.`);

  return null;
}

// `max` as <KeepAlive> takes it: a whole number above 0, or nothing for no limit; anything else warns and
// gives no limit.
export function keepAliveMax(value: unknown) {
  if(value == null || value === "")
    return Infinity;

  const max = Number(value);

  if(Number.isInteger(max) && max > 0)
    return max;

  if(DEVELOPMENT)
    console.warn(`[mana] <KeepAlive max="${String(value)}"> takes a whole number above 0; it keeps every component instead.`);

  return Infinity;
}

// Drops a component <KeepAlive> put away, for good: its entities are unmounted (their onUnmounted() hooks
// run) and its scope disposed.
export function destroyKeptView({ children, view }: KeepAliveKeptView) {
  for(const child of children)
    child.unmount();

  view.dispose();
}
