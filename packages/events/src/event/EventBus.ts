import { own } from "@mana-js/reactivity/internal/tracking";
import type { Application, ApplicationPlugin } from "@mana-js/runtime";
import { DEVELOPMENT } from "@mana-js/shared/mode";
import type {
  EventArgs,
  EventKey,
  EventListenerEntry,
  EventName,
} from "#event";
import { EVENTS, namedEventKey } from "#internal/events";

// An app's event bus (Vue 2's `$on`/`$emit`, which Vue 3 dropped): anything in the app can announce
// something (`emit`) and anything can listen (`on`), without either knowing the other. An event is a name
// (`"saved"`), typed by ManaEvents (C20), or a key made by eventKey(), typed by itself; either way a name
// can't be misspelt in TypeScript, and what's emitted matches what listeners take.
// A listener added in a component's setup() or in a store is removed when that goes away.
// It's an app plugin, made by createEvents(): app.use() provides it, for useEvents(). A bus belongs to
// one app; another app needs its own.
export default class EventBus implements ApplicationPlugin {
  private app: Application | null;

  constructor() {
    this.app = null;
  }

  // Calls every listener of the event with `args`, in the order they were added. A listener that throws is
  // reported, and the rest still run.
  emit<TName extends EventName>(event: TName, ...args: EventArgs<TName>): void;
  emit<TArgs extends readonly unknown[]>(key: EventKey<TArgs>, ...args: TArgs): void;
  emit(event: EventKey<readonly unknown[]> | string, ...args: readonly unknown[]) {
    const key = keyOf(event);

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

  // Removes a listener from the event (added with on() or once()).
  off<TName extends EventName>(event: TName, listener: (...args: EventArgs<TName>) => void): void;
  off<TArgs extends readonly unknown[]>(key: EventKey<TArgs>, listener: (...args: NoInfer<TArgs>) => void): void;
  off(event: EventKey<readonly unknown[]> | string, listener: (...args: never[]) => void) {
    const key = keyOf(event);

    for(const entry of [...this.entries(key)]) {
      if(entry.listener === listener)
        this.entries(key).delete(entry);
    }
  }

  // Listens to the event until the function it returns is called, or the scope it was called in (a
  // component's, a store's) is disposed.
  on<TName extends EventName>(event: TName, listener: (...args: EventArgs<TName>) => void): () => void;
  on<TArgs extends readonly unknown[]>(key: EventKey<TArgs>, listener: (...args: NoInfer<TArgs>) => void): () => void;
  on(event: EventKey<readonly unknown[]> | string, listener: (...args: never[]) => void) {
    return this.add(keyOf(event), { listener, once: false });
  }

  // Like on(), for the next emit only.
  once<TName extends EventName>(event: TName, listener: (...args: EventArgs<TName>) => void): () => void;
  once<TArgs extends readonly unknown[]>(key: EventKey<TArgs>, listener: (...args: NoInfer<TArgs>) => void): () => void;
  once(event: EventKey<readonly unknown[]> | string, listener: (...args: never[]) => void) {
    return this.add(keyOf(event), { listener, once: true });
  }

  private add(key: EventKey<readonly unknown[]>, entry: EventListenerEntry<readonly unknown[]>) {
    const stop = () => void this.entries(key).delete(entry);

    this.entries(key).add(entry);
    own({ dispose: stop });

    return stop;
  }

  // This bus's listeners of `key`, which the key keeps itself, one set per bus.
  private entries(key: EventKey<readonly unknown[]>) {
    let entries = key.listeners.get(this);

    if(!entries) {
      entries = new Set();
      key.listeners.set(this, entries);
    }

    return entries;
  }
}

// The key an event name stands for, or the key itself.
function keyOf(event: EventKey<readonly unknown[]> | string) {
  return typeof event == "string" ? namedEventKey(event) : event;
}
