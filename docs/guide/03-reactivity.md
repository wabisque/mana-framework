# Reactivity

Mana keeps the page in step with your state by tracking which values each part of the page reads. When a
value changes, only the parts that read it run again, and only their elements change. There's no virtual
DOM and nothing to compare.

Everything on this page works outside components too, so the samples are plain modules.

## Refs

`ref()` holds one value. Read and write it through `.value`:

```ts
import { effect, ref } from "@mana-js/mana";

const count = ref(0);

effect(() => console.log(`count is ${count.value}`)); // logs count is 0

count.value++; // logs count is 1
count.value = 1;
count.value = 5; // logs count is 5
```

`effect()` runs its function now and again whenever a value it read changes. Writing the same value again
(`count.value = 1`) changes nothing, so nothing runs.

In a template, a ref returned by `setup()` is read without `.value`: `{{ count }}`, `@click="count++"`.

A ref holding a plain object, array, `Map` or `Set` makes it reactive (see below), so changes inside it
are tracked too.

## Reactive objects

`reactive()` makes an object whose properties are tracked one by one. It works for plain objects, arrays,
`Map` and `Set`, and objects inside it become reactive as they're read:

```ts
import { effect, reactive } from "@mana-js/mana";

const invoice = reactive({
  number: "INV-001",
  lines: [{ description: "Design", amount: 400 }],
});

effect(() => {
  const total = invoice.lines.reduce((sum, line) => sum + line.amount, 0);

  console.log(`${invoice.number}: ${total}`); // logs INV-001: 400
});

invoice.lines.push({ description: "Build", amount: 600 }); // logs INV-001: 1000
invoice.lines[0].amount = 500; // logs INV-001: 1100
invoice.number = "INV-002"; // logs INV-002: 1100
```

Use `ref()` for single values and for values you replace whole; use `reactive()` for an object you change
in place, such as a form.

`readonly()` gives a view of a reactive object that can be read and tracked but not changed. A write warns
and does nothing. It's how a store or a component hands out state it wants to change only itself.

`isRef()`, `isReactive()` and `isReadonly()` tell you what a value is.

## Computed values

`computed()` derives a value from others. It's calculated when first read, then kept until something it
read changes:

```ts
import { computed, ref } from "@mana-js/mana";

const net = ref(100);
const rate = ref(0.2);
let calculations = 0;

const gross = computed(() => {
  calculations++;

  return net.value * (1 + rate.value);
});

console.log(gross.value); // logs 120
console.log(gross.value); // logs 120
console.log(calculations); // logs 1

net.value = 200;
rate.value = 0.05;
console.log(gross.value); // logs 210
console.log(calculations); // logs 2
```

The second read used the kept value. A computed value is lazy: changing `net` and `rate` only marked it
stale, and it recalculated once, the next time it was read. Effects that read a computed value run again only if its result
really changed.

A computed value is read-only, unless it's given a setter too, which says what writing it changes:

```ts
import { computed, ref } from "@mana-js/mana";

const pence = ref(250);
const pounds = computed({
  get: () => pence.value / 100,
  set: (value) => pence.value = Math.round(value * 100),
});

pounds.value = 3.5;
console.log(pence.value); // logs 350
```

## Effects

An effect is how the page itself stays current: every `{{ }}`, every bound attribute, every `m-if` and
`m-for` is one. You'll rarely need to write one yourself; [watchers](#watchers) are usually clearer.

Effects run **synchronously**. A write runs the effects that depend on it before it returns, so after
`count.value = 5`, the page already shows 5.

`effect()` returns the effect; `dispose()` stops it. An effect made in a component's `setup()` belongs to
that component, and stops when the component goes. Watchers and computed values are the same.

### Batching and untracking

`batch()` holds effects back until its function ends, so several writes update things once:

```ts
import { batch, effect, ref, untrack } from "@mana-js/mana";

const first = ref("Ama");
const last = ref("Mensah");
const greeting = ref("Hello");

effect(() => {
  const name = `${first.value} ${last.value}`;

  console.log(`${untrack(() => greeting.value)}, ${name}`); // logs Hello, Ama Mensah
});

batch(() => {
  first.value = "Kofi";
  last.value = "Boateng";
}); // logs Hello, Kofi Boateng

greeting.value = "Hi";
```

Event handlers in templates are batched for you. `untrack()` reads values without the effect depending on
them, so changing `greeting` didn't run the effect.

## Watchers

`watch()` calls a function when something changes, with the new value and the old one. Only the source is
tracked; the callback runs untracked.

```ts
import { reactive, ref, watch } from "@mana-js/mana";

const period = ref("2026-10");
const filters = reactive({ account: 1, search: "" });

watch(period, (value, old) => console.log(`${old} → ${value}`));
watch(() => filters.account, (account) => console.log(`account ${account}`));
watch(
  [() => filters.search, () => filters.account],
  ([search, account]) => console.log(`"${search}" in ${account}`),
);

period.value = "2026-11"; // logs 2026-10 → 2026-11
filters.search = "rent"; // logs "rent" in 1
```

The source can be a ref, a computed value, a function that returns a value, or an array of them. To watch
a whole reactive object, say what you mean: `watch(() => form, callback, { deep: true })`.

The callback is called only when the value really changes (for an array of sources, when any item does).
The options:

- `immediate`: call it once at the start too, with no old value;
- `deep`: read everything inside the value, so a change anywhere in it counts;
- `once`: stop after the first call.

`watch()` returns a function that stops it. A watcher made in `setup()` also stops when its component goes.

### Cleaning up

The callback's third argument, `onCleanup()`, registers something to do before the callback runs again,
or when the watcher stops. It's how you ignore an answer that arrives for an old value:

```ts
import { ref, watch } from "@mana-js/mana";

const query = ref("");
const results = ref<string[]>([]);

async function search(text: string) {
  await new Promise((resolve) => setTimeout(resolve, 10));

  return [`${text} 1`, `${text} 2`];
}

watch(query, async (text, _old, onCleanup) => {
  let stale = false;

  onCleanup(() => stale = true);

  const found = await search(text);

  if(!stale)
    results.value = found;
});

query.value = "re";
query.value = "rent";

await new Promise((resolve) => setTimeout(resolve, 50));
console.log(results.value.join(", ")); // logs rent 1, rent 2
```

The answer for `"re"` arrived after `query` had changed again, so it was ignored.

`onWatcherCleanup(cleanup)` does the same from anywhere inside the callback, before its first `await`.

## Loading data

`resource()` loads data and keeps it current. It calls its function now, and again when anything the
function read **before its first `await`** changes. `data` (the last answer), `loading` and `error` are
reactive:

```html Report.mana
<script lang="ts">
import { defineComponent, ref, resource } from "@mana-js/mana";

// Stands in for a request to your API.
async function fetchReport(month: string) {
  await new Promise((resolve) => setTimeout(resolve, 200));

  return {
    month,
    profit: month == "2026-10" ? 1200 : 900,
  };
}

export default defineComponent({
  setup() {
    const period = ref("2026-10");
    const report = resource(() => fetchReport(period.value));

    return {
      period,
      report,
    };
  },
});
</script>

<template>
  <select m-model="period">
    <option>2026-10</option>
    <option>2026-11</option>
  </select>

  <p m-if="report.error">Couldn't load the report.</p>
  <p m-else-if="report.data" :class="{ loading: report.loading }">Profit: {{ report.data.profit }}</p>
  <p m-else>Loading…</p>
</template>
```

<!-- test
assert.equal(text("p"), "Loading…");
await new Promise((resolve) => setTimeout(resolve, 400));
assert.equal(text("p"), "Profit: 1200");
const select = document.querySelector("select");
select.value = "2026-11";
select.dispatchEvent(new window.Event("change", { bubbles: true }));
await settle(1);
assert.equal(document.querySelector("p").className, "loading");
assert.equal(text("p"), "Profit: 1200");
await new Promise((resolve) => setTimeout(resolve, 400));
assert.equal(text("p"), "Profit: 900");
-->

Only the latest request counts. An answer that arrives after a newer request has started, or after the
component has gone, is ignored. While a new request is in flight, `data` keeps the last answer, so the page
can keep showing it, dimmed, until the new one arrives. `reload()` asks again.

Caching and retrying are left to you.

## Scopes

Effects, computed values, watchers and resources belong to the **scope** that was current when they were
made. A component's `setup()` runs in the component's scope, and an `m-if` branch has one of its own, so
everything stops when they go.

Outside a component, make a `Scope` yourself, run code in it, and dispose of it when you're done:

```ts
import { effect, ref, Scope } from "@mana-js/mana";

const count = ref(0);
const scope = new Scope();

scope.run(() => {
  effect(() => console.log(count.value)); // logs 0
});

count.value = 1; // logs 1
scope.dispose();
count.value = 2;
```
