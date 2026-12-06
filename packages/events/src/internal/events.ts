import { inject, injectionKey } from "@mana-js/runtime/internal/injection";
import type { EventKey } from "#event";
import { EventBus } from "#event";

// What app.use(createEvents()) provides, for useEvents().
export const EVENTS = injectionKey<EventBus>("events");

// The app's event bus, to install with app.use(). Keep it to listen from the code that creates the app
// (`events.on(SIGNED_OUT, …)` in main.ts).
export function createEvents() {
  return new EventBus();
}

// Makes an event: its name, and the types of what's emitted with it.
// `export const SIGNED_OUT = eventKey<[user: User]>("signedOut")`.
export function eventKey<TArgs extends readonly unknown[] = []>(name: string): EventKey<TArgs> {
  return { name, listeners: new WeakMap() };
}

// The key an event name stands for (C20): one per name, made the first time it's used, which every bus
// keeps that name's listeners under.
const NAMED = new Map<string, EventKey<readonly unknown[]>>();

export function namedEventKey(name: string) {
  const key = NAMED.get(name) ?? eventKey<readonly unknown[]>(name);

  NAMED.set(name, key);

  return key;
}

// The app's event bus, where inject() works (setup(), a store, a navigation guard). Keep it and use it
// later: `const events = useEvents()` in setup, then `events.emit(…)` in a handler.
export function useEvents() {
  const bus = inject(EVENTS, null);

  if(!bus)
    throw new Error("[mana] useEvents() needs app.use(createEvents()), and only works in setup(), a store or a navigation guard.");

  return bus;
}
