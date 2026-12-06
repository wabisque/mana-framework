export { default as EventBus } from "#event/EventBus";

// An event for an app's event bus, made by eventKey(). `TArgs` is what's emitted with it. `listeners` holds
// each bus's listeners of it; it's the key's own storage, not for use elsewhere.
export interface EventKey<TArgs extends readonly unknown[]> {
  readonly name: string;
  readonly listeners: WeakMap<object, Set<EventListenerEntry<TArgs>>>;
}

// One listener on an event bus, and whether it's for the next emit only.
// The app's events by name, for TypeScript (C20): an app adds to it, `declare module "@mana-js/mana" {
// interface ManaEvents { saved: [id: number] } }`, and `bus.emit("saved", 7)` is typed by it, while a
// name it doesn't list isn't accepted. JavaScript uses any name. An event key works without it.
export interface ManaEvents {}

// A name ManaEvents lists, and what's emitted with it.
export type EventName = keyof ManaEvents & string;

export type EventArgs<TName extends EventName> = ManaEvents[TName] extends readonly unknown[] ? ManaEvents[TName] : never;

// A listener, and whether it's for the next time only. `listener` is a method, so an entry for one event's
// arguments can be kept among anyone's (TypeScript compares a method's parameters both ways).
export interface EventListenerEntry<TArgs extends readonly unknown[]> {
  listener(...args: TArgs): void;
  once: boolean;
}
