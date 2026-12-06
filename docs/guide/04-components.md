# Components

A component is a piece of the page with its own template and state. Each one you use is an **instance**:
`setup()` runs once for it, and its template is built for it. Components take **props** from their
parent, tell it things through **events**, and take markup from it through **slots**.

## Defining and using one

`defineComponent()` takes a component's definition and gives it back, typed. In a `.mana` file the
template comes from the file's `<template>`; elsewhere it's the `template` option.

```html Badge.mana
<script lang="ts">
import { defineComponent } from "@mana-js/mana";

export default defineComponent({
  props: {
    label: { type: String, required: true },
    tone: { type: String, default: "neutral" },
  },
});
</script>

<template>
  <span class="badge" :class="tone">{{ label }}</span>
</template>
```

A template that uses it lists it in `components`:

```html Invoice.mana
<script lang="ts">
import { defineComponent } from "@mana-js/mana";

import Badge from "./Badge.mana";

export default defineComponent({
  components: { Badge },
});
</script>

<template>
  <h1>Invoice 42 <Badge label="Paid" tone="good" /></h1>
  <p>Due <badge label="Overdue"></badge></p>
</template>
```

<!-- test
const [paid, overdue] = document.querySelectorAll(".badge");
assert.equal(paid.outerHTML, '<span class="badge good">Paid</span>');
assert.equal(overdue.outerHTML, '<span class="badge neutral">Overdue</span>');
-->

To make a component available to every template in the app, register it on the app instead:
`app.component("Badge", Badge)`. A template's own `components` are looked up first.

### Which tags are components

A tag's case decides whether Mana looks for a component or an HTML element first:

- **PascalCase** (`<Badge>`, `<Button>`) looks for a registered component, then for an HTML element. So
  `<Button>` is your component and `<button>` is the native one, and a `Button` component can use
  `<button>` in its own template without finding itself.
- **Anything else** (`<badge>`, `<text-field>`) looks for an HTML element, then for a component.

`TextField`, `text-field` and `textfield` all find a component registered as `TextField`. A tag that's
neither is made as an element, with a warning, so a misspelt component shows up. A custom element the page
has already defined (with `customElements.define()`) is made as it is, without a warning; define custom
elements before mounting the app.

## Props

A component declares the props it takes, as Vue does:

```ts
import { defineComponent } from "@mana-js/mana";

export default defineComponent({
  props: {
    title: { type: String, required: true },
    count: { type: Number, default: 0 },
    disabled: { type: Boolean },
    tags: { type: Array, default: () => [] },
    when: { type: [Date, String] },
  },
  setup(props) {
    console.log(props.title.toUpperCase(), props.count + 1);

    return {};
  },
  template: "<p>{{ title }}</p>",
});
```

<!-- test
-->

- `type` is a class: `String`, `Number`, `Boolean`, `Array`, `Object`, `Function`, `Date`, `Symbol`,
  `BigInt`, any class of your own, or an array of them.
- `required: true` warns when the prop is missing.
- `default` is used when the prop isn't passed, or is `undefined`. A function gives the default instead,
  called for each instance, so each one gets its own array or object (unless the type is `Function`).
- A `Boolean` prop is `true` when its attribute is written bare (`<Toggle disabled>`), and `false` when
  it's left out.

`setup(props)` gets the props, typed from the declaration: here `props.title` is a `string`,
`props.count` a `number`, and `props.when` a `Date | string | undefined`. The template sees them by name.

Props are read-only. Assigning one in `setup()` throws, and in a template it's reported. Props are
reactive, so reading one inside a `computed()` or `watch()` follows it.

A wrong type or a missing required prop **warns** and passes the value anyway, as Vue does:

```html Total.mana
<script lang="ts">
import { defineComponent } from "@mana-js/mana";

export default defineComponent({
  props: {
    amount: { type: Number, required: true },
  },
});
</script>

<template>
  <strong>{{ amount }}</strong>
</template>
```

```html Totals.mana
<script lang="ts">
import { defineComponent } from "@mana-js/mana";

import Total from "./Total.mana";

export default defineComponent({
  components: { Total },
  setup() {
    return { subtotal: 120 };
  },
});
</script>

<template>
  <Total :amount="subtotal" />
  <Total amount="3" />
</template>
```

<!-- test
warned(/The prop "amount" expects Number, but got the string "3"/);
assert.equal(text(), "120 3");
-->

A plain attribute passes text: `amount="3"` is the string `"3"`, and in TypeScript `mana-tsc` reports it as
well (see [type checking](05-single-file-components.md#type-checking)). To pass a number, a boolean, an
object or anything from `setup()`, bind it: `:amount="3"`. Write props in kebab-case or camelCase on the tag;
`:due-date` passes `dueDate`.

### Typing objects and arrays

`type: Array` types a prop `unknown[]`. To give it a precise type without a cast, check it with a **type
guard**: `validator` checks the whole value, and `items` checks each item of an array. The guard's type
becomes the prop's type:

```ts src/lines.ts
export interface Line {
  description: string;
  amount: number;
}

export function isLine(value: unknown): value is Line {
  return typeof value == "object" && value != null
    && "description" in value && typeof value.description == "string"
    && "amount" in value && typeof value.amount == "number";
}
```

```html src/LineTable.mana
<script lang="ts">
import { computed, defineComponent } from "@mana-js/mana";

import { isLine } from "./lines";

export default defineComponent({
  props: {
    lines: { type: Array, items: isLine, required: true },
  },
  setup(props) {
    // props.lines is a readonly Line[].
    const total = computed(() => props.lines.reduce((sum, line) => sum + line.amount, 0));

    return { total };
  },
});
</script>

<template>
  <table>
    <tr m-for="line in lines"><td>{{ line.description }}</td><td>{{ line.amount }}</td></tr>
    <tr><th>Total</th><th>{{ total }}</th></tr>
  </table>
</template>
```

```html src/Quote.mana
<script lang="ts">
import { defineComponent } from "@mana-js/mana";

import LineTable from "./LineTable.mana";

export default defineComponent({
  components: { LineTable },
  setup() {
    return {
      lines: [
        { description: "Design", amount: 400 },
        { description: "Build", amount: 600 },
      ],
    };
  },
});
</script>

<template>
  <LineTable :lines="lines" />
  <LineTable :lines="[{ description: 'Hosting' }]" />
</template>
```

<!-- test
warned(/Item 0 of the prop "lines" isn't what its items check expects/);
const [first, second] = document.querySelectorAll("table");
assert.equal(first.textContent.replace(/\s+/g, ""), "Design400Build600Total1000");
assert.equal(second.querySelectorAll("tr").length, 2);
-->

A value the check turns down warns and is passed anyway, like a wrong type. With a guard's type, `mana-tsc`
reports the second table's line before it runs.

## Events

A component tells its parent that something happened by **emitting** an event. It declares the events
in `emits`, and calls `emit()` from `setup()`'s second argument (or `$emit` in its template):

```html Rating.mana
<script lang="ts">
import { defineComponent } from "@mana-js/mana";

export default defineComponent({
  props: {
    value: { type: Number, default: 0 },
  },
  emits: ["rated"],
  setup(_props, { emit }) {
    return { rate: (stars: number) => emit("rated", stars) };
  },
});
</script>

<template>
  <button m-for="stars in 5" @click="rate(stars)">{{ stars <= value ? "★" : "☆" }}</button>
</template>
```

The parent listens with `@`, as for a DOM event. A function gets everything emitted; code gets the first
value as `$event`:

```html Review.mana
<script lang="ts">
import { defineComponent, ref } from "@mana-js/mana";

import Rating from "./Rating.mana";

export default defineComponent({
  components: { Rating },
  setup() {
    return { stars: ref(0) };
  },
});
</script>

<template>
  <Rating :value="stars" @rated="stars = $event" />
  <p>{{ stars }} stars</p>
</template>
```

<!-- test
await click("button:nth-of-type(4)");
assert.equal(text(), "★★★★☆ 4 stars");
-->

`emit()` only takes the declared names, as a type error. Names match across cases: `emit("itemPicked")`
is heard by `@item-picked`. A listener for an event the component doesn't declare passes on to its root
element as a DOM listener (see [Attributes that pass on](#attributes-that-pass-on)).

### `m-model` on a component

`m-model` on a component's tag links a prop to a value of the parent's. By default the prop is
`modelValue`; `m-model:title` links `title`. Declare the prop with `model: true`, and the component can
write it, which writes the parent's value:

```html Stepper.mana
<script lang="ts">
import { defineComponent } from "@mana-js/mana";

export default defineComponent({
  props: {
    modelValue: { type: Number, default: 0, model: true },
  },
  setup(props) {
    return { step: (by: number) => props.modelValue = props.modelValue + by };
  },
});
</script>

<template>
  <button class="down" @click="step(-1)">−</button>
  <input type="number" m-model.number="modelValue">
  <button class="up" @click="step(1)">+</button>
</template>
```

```html Order.mana
<script lang="ts">
import { defineComponent, ref } from "@mana-js/mana";

import Stepper from "./Stepper.mana";

export default defineComponent({
  components: { Stepper },
  setup() {
    return { quantity: ref(2) };
  },
});
</script>

<template>
  <Stepper m-model="quantity" />
  <p>{{ quantity }}</p>
</template>
```

<!-- test
assert.equal(document.querySelector("input").value, "2");
await click(".up");
await click(".up");
assert.equal(text("p"), "4");
await input("input", "10");
assert.equal(text("p"), "10");
-->

Without `m-model` on its tag, a model prop keeps a value of its own, so the component works either way.

## Attributes that pass on

Anything on a component's tag that isn't a declared prop or event (`class`, `id`, `aria-*`, a `@click`)
passes on to the component's root element. `class` and `style` add to the root's own:

```html Card.mana
<script lang="ts">
import { defineComponent } from "@mana-js/mana";

export default defineComponent({});
</script>

<template>
  <section class="card">
    <slot />
  </section>
</template>
```

```html Dashboard.mana
<script lang="ts">
import { defineComponent } from "@mana-js/mana";

import Card from "./Card.mana";

export default defineComponent({
  components: { Card },
});
</script>

<template>
  <Card id="cash" class="wide" aria-label="Cash">£1,200</Card>
</template>
```

<!-- test
const card = document.querySelector("section");
assert.equal(card.outerHTML.replace(/\s+</g, "<").replace(/>\s+/g, ">"), '<section class="card wide" id="cash" aria-label="Cash">£1,200</section>');
-->

A component with several root elements passes nothing on, and warns if anything was given. To choose
where things go, set `inheritAttrs: false` and bind `$attrs` (or `attrs` from `setup()`'s second
argument, or `useAttrs()`) yourself: `<input m-bind="$attrs">`.

## Slots

A component shows the markup its tag was given wherever its template has a `<slot>`. A slot's own content
is the fallback, shown when nothing was given. **Named slots** are filled with `<template #name>`, and
everything else fills the default one:

```html Panel.mana
<script lang="ts">
import { defineComponent } from "@mana-js/mana";

export default defineComponent({});
</script>

<template>
  <article>
    <header><slot name="title">Untitled</slot></header>
    <slot />
    <footer m-if="$slots.actions"><slot name="actions" /></footer>
  </article>
</template>
```

```html Panels.mana
<script lang="ts">
import { defineComponent } from "@mana-js/mana";

import Panel from "./Panel.mana";

export default defineComponent({
  components: { Panel },
});
</script>

<template>
  <Panel>
    <template #title>Cash</template>
    <p>£1,200</p>
    <template #actions><button>Reconcile</button></template>
  </Panel>
  <Panel><p>Nothing yet</p></Panel>
</template>
```

<!-- test
const [cash, empty] = document.querySelectorAll("article");
assert.equal(cash.textContent.replace(/\s+/g, " ").trim(), "Cash £1,200 Reconcile");
assert.equal(empty.textContent.replace(/\s+/g, " ").trim(), "Untitled Nothing yet");
assert.equal(empty.querySelector("footer"), null);
-->

Slot content is built in the template that wrote it, so it uses that template's state, not the
component's. `$slots` in a template (and `slots` in `setup()`'s second argument, or `useSlots()`) says
which slots were given content.

### Scoped slots

A slot can pass values back to the content that fills it. Its attributes, other than `name`, are its
props, and `#name="props"` receives them:

```html List.mana
<script lang="ts">
import { defineComponent } from "@mana-js/mana";

export default defineComponent({
  props: {
    items: { type: Array, required: true },
  },
});
</script>

<template>
  <ul>
    <li m-for="(item, index) in items">
      <slot name="item" :item="item" :index="index">{{ item }}</slot>
    </li>
  </ul>
</template>
```

```html People.mana
<script lang="ts">
import { defineComponent } from "@mana-js/mana";

import List from "./List.mana";

export default defineComponent({
  components: { List },
  setup() {
    return { people: ["Ama", "Kofi"] };
  },
});
</script>

<template>
  <List :items="people">
    <template #item="slot">{{ slot.index + 1 }}: <b>{{ slot.item }}</b></template>
  </List>
</template>
```

<!-- test
assert.deepEqual([...document.querySelectorAll("li")].map((item) => item.textContent.trim()), ["1: Ama", "2: Kofi"]);
-->

For the default slot's props, write `m-slot="props"` on the component's own tag.

## Lifecycle

`onMounted()` runs once the component's elements are in the page, and `onUnmounted()` when the component
goes. Call them in `setup()`:

```html Clock.mana
<script lang="ts">
import { defineComponent, onMounted, onUnmounted, ref } from "@mana-js/mana";

export default defineComponent({
  setup() {
    const now = ref(new Date(2026, 10, 15, 9, 30));
    let timer = 0;

    onMounted(() => {
      timer = window.setInterval(() => now.value = new Date(), 1000);
    });

    onUnmounted(() => window.clearInterval(timer));

    return { now };
  },
});
</script>

<template>
  <time>{{ now.toLocaleTimeString("en-GB") }}</time>
</template>
```

<!-- test
assert.equal(text(), "09:30:00");
-->

Mounted hooks run innermost first, so a parent's runs after its children's. `onActivated()` and
`onDeactivated()` are for components kept alive (see [Keeping a component alive](#keeping-a-component-alive)).
Effects, watchers and resources made in `setup()` need no unmounted hook: they stop with the component.

## Template refs

To reach an element in the template, give it `ref="name"` and read it with `useTemplateRef("name")`. Pass
the element's class to have it typed (and checked), or give its type as a type argument to have it typed
only, `useTemplateRef<HTMLInputElement>("field")`:

```html NameField.mana
<script lang="ts">
import { defineComponent, onMounted, useTemplateRef } from "@mana-js/mana";

export default defineComponent({
  setup(_props, { expose }) {
    const field = useTemplateRef("field", HTMLInputElement);

    // field.value is an HTMLInputElement, or null.
    const focus = () => field.value?.focus();

    onMounted(focus);
    expose({ focus });

    return {};
  },
});
</script>

<template>
  <input ref="field" placeholder="Name">
</template>
```

<!-- test
assert.equal(document.activeElement, document.querySelector("input"));
-->

The ref is filled when the element is built, so it's there by `onMounted()`, and goes back to `null`
when the element goes. Inside an `m-for` it holds an array. Returning a ref of the same name from `setup()`
works too: `ref="field"` fills it.

On a component's tag, the ref gets that component's instance: what its `setup()` returned, refs
unwrapped, or only what it passed to `expose()`. Here a parent could call `nameField.value.focus()`.

## Providing and injecting

A component can make a value available to every component inside it, however deep, without passing it
down as props. `injectionKey<T>()` makes a typed key; `provide()` stores a value under it; `inject()`
finds the nearest one:

```ts src/theme.ts
import { injectionKey, type Ref } from "@mana-js/mana";

export const THEME = injectionKey<Ref<string>>("theme");
```

```html src/ThemeName.mana
<script lang="ts">
import { defineComponent, inject, ref } from "@mana-js/mana";

import { THEME } from "./theme";

export default defineComponent({
  setup() {
    // A Ref<string>: the provided one, or the fallback.
    const theme = inject(THEME, ref("light"));

    return { theme };
  },
});
</script>

<template>
  <span>{{ theme }}</span>
</template>
```

```html src/Settings.mana
<script lang="ts">
import { defineComponent, provide, ref } from "@mana-js/mana";

import ThemeName from "./ThemeName.mana";
import { THEME } from "./theme";

export default defineComponent({
  components: { ThemeName },
  setup() {
    const theme = ref("dark");

    provide(THEME, theme);

    return { theme };
  },
});
</script>

<template>
  <p>Theme: <ThemeName /></p>
  <button @click="theme = 'light'">Light</button>
</template>
```

<!-- test
assert.equal(text("p"), "Theme: dark");
await click("button");
assert.equal(text("p"), "Theme: light");
-->

Provide a ref or a reactive object, and whoever injects it follows its changes. `app.provide(key, value)`
provides to the whole app. `inject()` without a fallback gives `undefined` when nothing was provided.

A name works as a key does: `provide("theme", theme)` and `inject("theme")`, with no key to share, as
suits JavaScript. In TypeScript, the names are typed by `ManaInjections`, which your app extends:

```ts
import { type Ref } from "@mana-js/mana";

declare module "@mana-js/mana" {
  interface ManaInjections {
    accent: Ref<string>;
  }
}
```

A name and a key are different values, even with the same description.

## Choosing a component as you go

`<Component :is="…">` renders the component (or element) `is` names, and switches when it changes. `is`
can be a component, a registered component's name, an HTML tag's name, or `null` for nothing:

```html Tabs.mana
<script lang="ts">
import { defineComponent, ref } from "@mana-js/mana";

import Badge from "./Badge.mana";
import Clock from "./Clock.mana";

export default defineComponent({
  setup() {
    const tabs = { Badge, Clock };

    return { tabs, current: ref<keyof typeof tabs>("Badge") };
  },
});
</script>

<template>
  <button m-for="(_tab, name) in tabs" @click="current = name">{{ name }}</button>
  <Component :is="tabs[current]" label="Hello" />
</template>
```

<!-- test
assert.equal(text(".badge"), "Hello");
await click("button:nth-of-type(2)");
assert.equal(document.querySelector(".badge"), null);
assert.equal(text("time"), "09:30:00");
-->

### Keeping a component alive

A component that `<Component :is>` switches away from is unmounted, and starts afresh when it comes back.
Wrap it in `<KeepAlive>` to put it away instead, with its state, and bring it back as it was:

```html KeptTabs.mana
<script lang="ts">
import { defineComponent, ref } from "@mana-js/mana";

import Order from "./Order.mana";
import Panels from "./Panels.mana";

export default defineComponent({
  setup() {
    const tabs = { Order, Panels };

    return { tabs, current: ref<keyof typeof tabs>("Order") };
  },
});
</script>

<template>
  <button m-for="(_tab, name) in tabs" @click="current = name">{{ name }}</button>
  <KeepAlive :max="5">
    <Component :is="tabs[current]" />
  </KeepAlive>
</template>
```

<!-- test
await click(".up");
assert.equal(text("p"), "3");
await click("button:nth-of-type(2)");
await click("button:nth-of-type(1)");
assert.equal(text("p"), "3");
-->

`include` and `exclude` choose which components are kept, by name (a list, `"Order, Panels"`, or an
array), and `max` how many, dropping the one shown least recently. A kept component keeps running while
it's away, and `onActivated()` and `onDeactivated()` tell it when it comes and goes. For pages,
`<RouterView keep-alive>` does this (see [The router](06-router.md#keeping-pages-alive)).

### Starting afresh with `:key`

A bound `:key` on any element or component rebuilds it, with fresh state, whenever the key changes. It's
the simplest way to reset a form when it's switched to another record:
`<InvoiceForm :key="invoice.id" :invoice="invoice" />`.

## Teleport

`<Teleport to="body">` renders its content somewhere else in the page (a selector or an element), while it
stays part of the component that wrote it: its state, listeners and provided values all still apply, and
it goes when the component goes. It's for menus, toasts and popups that mustn't be clipped by their
container.

```html Toast.mana
<script lang="ts">
import { defineComponent } from "@mana-js/mana";

export default defineComponent({
  setup() {
    return { message: "Saved" };
  },
});
</script>

<template>
  <div class="page">
    <Teleport to="body">
      <p class="toast">{{ message }}</p>
    </Teleport>
  </div>
</template>
```

<!-- test
assert.equal(document.querySelector(".page").children.length, 0);
assert.equal(document.body.lastElementChild.textContent, "Saved");
-->

`disabled` renders the content in place instead. (For dialogs, use the native `<dialog>`, which the
browser puts above the page itself: see [Templates](02-templates.md#dialogs).)
