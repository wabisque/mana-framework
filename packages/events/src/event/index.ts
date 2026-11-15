export { default as EventBus } from "#event/EventBus";

// An event for an app's event bus, made by eventKey(). `TArgs` is what's emitted with it. `listeners` holds
// each bus's listeners of it; it's the key's own storage, not for use elsewhere.
export interface EventKey<TArgs extends readonly unknown[]> {
  readonly name: string;
  readonly listeners: WeakMap<object, Set<EventListenerEntry<TArgs>>>;
}

// One listener on an event bus, and whether it's for the next emit only.
export interface EventListenerEntry<TArgs extends readonly unknown[]> {
  listener: (...args: TArgs) => void;
  once: boolean;
}
