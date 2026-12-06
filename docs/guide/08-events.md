# App events

Component events (see [Components](04-components.md#events)) go from a component to its parent. Sometimes
something happens that parts of the app far from each other care about: the user signs out, an invoice
is issued, the organisation changes. An **event bus** carries those.

An event is a typed key: its name, and the types of what's sent with it. Define your app's events in one
module, so everyone uses the same keys:

```ts src/events.ts
import { eventKey } from "@mana-js/mana";

export const SIGNED_OUT = eventKey<[name: string]>("signedOut");
export const INVOICE_ISSUED = eventKey<[id: number, total: number]>("invoiceIssued");
```

`createEvents()` makes the app's bus, which `app.use()` installs. Keep it to listen from the code that
creates the app:

```ts src/main.ts
import { createApp, createEvents } from "@mana-js/mana";

import App from "./App.mana";
import { INVOICE_ISSUED, SIGNED_OUT } from "./events";

const app = createApp(App);
const events = createEvents();

app.use(events);

events.on(SIGNED_OUT, (name) => console.log(`Goodbye, ${name}`));
events.once(INVOICE_ISSUED, (id, total) => console.log(`Invoice ${id} issued for £${total}`));

app.mount("#app");
```

In a component (or a store, or a router guard), `useEvents()` gives the bus. `emit()` sends an event, and
`on()` and `once()` listen; a listener added in `setup()` is removed when the component goes:

```html src/App.mana
<script lang="ts">
import { defineComponent, ref, useEvents } from "@mana-js/mana";

import { INVOICE_ISSUED, SIGNED_OUT } from "./events";

export default defineComponent({
  setup() {
    const events = useEvents();
    const issued = ref(0);

    events.on(INVOICE_ISSUED, () => issued.value++);

    return {
      issued,
      issue: () => events.emit(INVOICE_ISSUED, issued.value + 1, 120),
      signOut: () => events.emit(SIGNED_OUT, "Ama"),
    };
  },
});
</script>

<template>
  <button class="issue" @click="issue">Issue</button>
  <button class="sign-out" @click="signOut">Sign out</button>
  <p>{{ issued }} issued</p>
</template>
```

<!-- test src/main.ts
await click(".issue");
await click(".issue");
await click(".sign-out");
assert.equal(text("p"), "2 issued");
assert.deepEqual(logs, ["Invoice 1 issued for £120", "Goodbye, Ama"]);
-->

The key's types check both ends: `emit(INVOICE_ISSUED, "42")` is a type error, and the listener's `id` and
`total` are numbers without saying so.

- `on(key, listener)` and `once(key, listener)` return a function that stops listening; `off(key,
  listener)` does the same.
- `emit(key, …args)` calls the listeners in the order they were added. One that throws is reported, and
  the rest still run.

`useEvents()` throws when the app has no bus, or when it's called outside `setup()`, a store or a guard.
Keep what it returns, and emit from handlers later, as above.

### Events by name

An event can also be just its name, with no key to define and share, which suits JavaScript:

```js
import { createEvents } from "@mana-js/mana";

const events = createEvents();

events.on("saved", (id) => console.log(`Saved ${id}`));
events.emit("saved", 7); // logs Saved 7
```

In TypeScript, the names are typed by `ManaEvents`, which your app extends once, with what each event
sends. A name it doesn't list is a type error, and so is the wrong arguments for one it does:

```ts src/event-names.ts
import { createEvents } from "@mana-js/mana";

declare module "@mana-js/mana" {
  interface ManaEvents {
    paid: [invoice: number, amount: number];
  }
}

const events = createEvents();

events.on("paid", (invoice, amount) => console.log(`Invoice ${invoice}: ${amount.toFixed(2)}`));
events.emit("paid", 12, 40); // logs Invoice 12: 40.00
```

<!-- test
assert.deepEqual(logs, ["Invoice 12: 40.00"]);
-->

A name and a key are different events, even with the same name: pick one way for each event.
