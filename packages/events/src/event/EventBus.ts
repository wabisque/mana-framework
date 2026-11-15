import { own } from "@mana-js/reactivity/internal/tracking";
import type { Application, ApplicationPlugin } from "@mana-js/runtime";
import { DEVELOPMENT } from "@mana-js/shared/mode";
import type { EventKey, EventListenerEntry } from "#event";
import { EVENTS } from "#internal/events";

// An app's event bus (Vue 2's `$on`/`$emit`, which Vue 3 dropped): anything in the app can announce
// something (`emit`) and anything can listen (`on`), without either knowing the other. Events are typed
// keys made by eventKey(), so a name can't be misspelt and what's emitted matches what listeners take.
// A listener added in a component's setup() or in a store is removed when that goes away.
// It's an app plugin, made by createEvents(): app.use() provides it, for useEvents(). A bus belongs to
// one app; another app needs its own.
export default class EventBus implements ApplicationPlugin {
  private app: Application | null;

  constructor() {
    this.app = null;
  }

  // Calls every listener of `key` with `args`, in the order they were added. A listener that throws is
  // reported, and the rest still run.
  emit<TArgs extends readonly unknown[]>(key: EventKey<TArgs>, ...args: TArgs) {
    for(const entry of [...this.entries(key)]) {
      if(entry.once)
        this.entries(key).delete(entry);

      try {
        entry.listener(...args);
      } catch(error) {
        console.error(`[mana] A listener of the "${key.name}" event threw.`, error);
      }
    }
  }

  install(app: Application) {
    if(this.app) {
      if(DEVELOPMENT)
        console.warn("[mana] This event bus already belongs to an app; each app needs its own createEvents().");

      return;
    }

    this.app = app;
    app.provide(EVENTS, this);
  }

  // Removes a listener from `key` (added with on() or once()).
  off<TArgs extends readonly unknown[]>(key: EventKey<TArgs>, listener: (...args: TArgs) => void) {
    for(const entry of [...this.entries(key)]) {
      if(entry.listener === listener)
        this.entries(key).delete(entry);
    }
  }

  // Listens to `key` until the function it returns is called, or the scope it was called in (a
  // component's, a store's) is disposed.
  on<TArgs extends readonly unknown[]>(key: EventKey<TArgs>, listener: (...args: TArgs) => void) {
    return this.add(key, { listener, once: false });
  }

  // Like on(), for the next emit only.
  once<TArgs extends readonly unknown[]>(key: EventKey<TArgs>, listener: (...args: TArgs) => void) {
    return this.add(key, { listener, once: true });
  }

  private add<TArgs extends readonly unknown[]>(key: EventKey<TArgs>, entry: EventListenerEntry<TArgs>) {
    const stop = () => void this.entries(key).delete(entry);

    this.entries(key).add(entry);
    own({ dispose: stop });

    return stop;
  }

  // This bus's listeners of `key`, which the key keeps itself, one set per bus.
  private entries<TArgs extends readonly unknown[]>(key: EventKey<TArgs>) {
    let entries = key.listeners.get(this);

    if(!entries) {
      entries = new Set();
      key.listeners.set(this, entries);
    }

    return entries;
  }
}
