# Single-file components

A `.mana` file holds one component: its script, its template and its styles, in one place. Vite compiles
it through Mana's plugin, and `mana-tsc` checks its types. ([Getting started](01-getting-started.md#with-vite)
sets a project up.)

## The file

```html src/Greeting.mana
<script lang="ts">
import { defineComponent } from "@mana-js/mana";

export default defineComponent({
  props: {
    name: { type: String, required: true },
  },
  setup(props) {
    return { initial: props.name.charAt(0) };
  },
});
</script>

<template>
  <p class="greeting"><span class="initial">{{ initial }}</span> Hello, {{ name }}!</p>
</template>

<style scoped>
.greeting {
  display: flex;
  gap: 8px;
}

.initial {
  font-weight: bold;
}
</style>
```

```html src/App.mana
<script lang="ts">
import { defineComponent } from "@mana-js/mana";

import Greeting from "./Greeting.mana";

export default defineComponent({
  components: { Greeting },
});
</script>

<template>
  <Greeting name="Ama" />
</template>
```

<!-- test
const greeting = document.querySelector(".greeting");
assert.equal(greeting.textContent, "A Hello, Ama!");
const mark = [...greeting.attributes].find((attribute) => attribute.name.startsWith("data-m-")).name;
assert.equal(greeting.querySelector(".initial").hasAttribute(mark), true);
-->

- **`<template>`**: exactly one, the component's template. Mana reads it when the file is compiled, so a
  mistake in it fails the build, at its file, line and column.
- **`<script lang="ts">`** (or `<script>` for JavaScript): at most one. Its default export is the
  component, written as anywhere else, without `template`, which the compiler adds. A component that only
  displays its props, or nothing at all, can leave the script out.
- **`<style>`**: any number. Plain `<style>` is ordinary global CSS; `<style scoped>` reaches only this
  component's elements.

Blocks can come in any order, with only whitespace and HTML comments between them. A comment at the top is
a good place to say what the component is for. The script can also be written as `setup()`'s body:
[`<script setup>`](#script-setup), below.

The samples in this guide show `.mana` files highlighted as HTML. In VS Code, Mana's own extension
highlights them properly (see [Editors](#editors)).

## `<script setup>`

With `<script setup>`, the script is `setup()`'s body, run for each instance, and everything it declares
or imports at its top level is the template's: no `return`, and no `components` list for what it imports.

```html src/Counter.mana
<script setup lang="ts">
import { computed, ref } from "@mana-js/mana";

const props = defineProps({
  step: { type: Number, default: 1 },
});
const emit = defineEmits(["reached"]);

const count = ref(0);
const label = computed(() => `${count.value} (+${props.step})`);

function add() {
  count.value += props.step;

  if(count.value >= 10)
    emit("reached", count.value);
}
</script>

<template>
  <button class="counter" @click="add">{{ label }}</button>
</template>
```

```html src/App.mana
<script setup lang="ts">
import { ref } from "@mana-js/mana";

import Counter from "./Counter.mana";

const reached = ref(0);
</script>

<template>
  <Counter :step="5" @reached="reached = $event" />
  <p class="reached">{{ reached ? `Reached ${reached}` : "Not yet" }}</p>
</template>
```

<!-- test
assert.equal(text(".counter"), "0 (+5)");
await click(".counter");
assert.equal(text(".reached"), "Not yet");
await click(".counter");
assert.equal(text(".counter"), "10 (+5)");
assert.equal(text(".reached"), "Reached 10");
-->

What would be `defineComponent()`'s options are declared with **macros**, which the compiler replaces, so
they're never imported:

- **`defineProps({ … })`** declares the props, written as `props` is (so `type`, `required`, `default`,
  `model`, `validator` and `items` all work), and gives the props object, typed from it. The template
  reads them by name too. In TypeScript, `defineProps<{ … }>()` declares them by type (below).
- **`defineEmits([ … ])`** declares the events, and gives `emit()`, which takes only those; or
  `defineEmits<{ … }>()`, by type.
- **`defineModel()`** declares a two-way prop, and gives its value (below).
- **`defineExpose({ … })`** chooses what a `ref` on the component's tag sees, as `expose()` does.
- **`defineOptions({ … })`** gives the rest: `name`, `inheritAttrs`, `components`.

Each is called once, at the script's top level, with what's known before the component runs: literals,
and what's imported or declared in a plain `<script>` (below), not the setup's own variables.

### Props, events and models by type

With `lang="ts"`, props and events can be declared by their types alone, and Mana works out what it
checks at runtime from them. Defaults go in `withDefaults()`, and `defineModel()` declares a two-way prop
(what `m-model` on the tag links, as `model: true` does) and gives its value, which can be written:

```html src/Invoice.mana
<script setup lang="ts">
import { computed } from "@mana-js/mana";

interface Line {
  label: string;
  amount: number;
}

const props = withDefaults(defineProps<{
  number: string;
  lines?: Line[];
  paid?: boolean;
}>(), {
  lines: () => [],
});
const emit = defineEmits<{
  pay: [number: string, total: number];
}>();
const note = defineModel<string>({ default: "" });

const total = computed(() => props.lines.reduce((sum, line) => sum + line.amount, 0));
</script>

<template>
  <h2>{{ number }} <span class="state">{{ paid ? "paid" : "due" }}</span></h2>
  <p class="total">{{ total }}</p>
  <input class="note" m-model="note">
  <button class="pay" @click="emit('pay', number, total)">Pay</button>
</template>
```

```html src/App.mana
<script setup lang="ts">
import { ref } from "@mana-js/mana";

import Invoice from "./Invoice.mana";

const note = ref("Net 30");
const lines = [{ label: "Design", amount: 400 }, { label: "Build", amount: 600 }];

function pay(number: string, total: number) {
  note.value = `${number} paid: ${total}`;
}
</script>

<template>
  <Invoice number="INV-0012" :lines="lines" m-model="note" @pay="pay" />
  <p class="note-text">{{ note }}</p>
</template>
```

<!-- test
assert.equal(text(".state"), "due");
assert.equal(text(".total"), "1000");
assert.equal(document.querySelector(".note").value, "Net 30");
await click(".pay");
assert.equal(text(".note-text"), "INV-0012 paid: 1000");
assert.equal(document.querySelector(".note").value, "INV-0012 paid: 1000");
-->

`emit()` takes only the events the type lists, each with its arguments, and the props are typed as
written, with a default (or a `boolean`, which is `false` when it isn't passed) always set. At runtime, a
prop's type gives what it's checked against: `string` is `String`, `Line[]` is `Array`, `"a" | "b"` is
`String`, an interface is `Object`, a class declared in a plain `<script>` is that class. A type Mana
can't follow (an import, `any`, `keyof …`) isn't checked; so for a prop to be `false` when it isn't
passed, write `boolean` itself, not an imported alias for it. The props' type can be written in place, or
be a type or interface the file declares (with what it extends, `&`, and `Partial<>`), not an imported
one; the same goes for the events' type, written as above or as call signatures,
`{ (event: "pay", total: number): void }`. Types and interfaces at the top of `<script setup>` are moved to the module's top level,
so the macros' types can name them.

`defineModel()` takes a name for a model other than `m-model`'s own, `defineModel<number>("count")` for
`m-model:count`, and options as a prop's: `{ required: true }`, `{ default: 0 }`. Outside `<script setup>`,
`useModel(props, "count")` gives the same value.
`useAttrs()` and `useSlots()` give what `setup()`'s second argument would, `attrs` and `slots`, and work in
any `setup()`.

A component used in the template is found by its tag among the component's own `components` first, then
among what the script declares and imports (`<Counter>` or `<counter>` for `Counter`), then app-wide.

### Beside a plain `<script>`

A file can have a plain `<script>` too, for what runs once, when the file is loaded, rather than for each
instance: types, constants, helpers, and named exports, which `import { … } from "./File.mana"` reaches.
What it declares reaches the template as well. Both scripts are in the same language; the plain one can't
`export default` (the component is the setup's), and the setup can't export at all.

```html src/Sizes.mana
<script lang="ts">
export const SIZES = ["small", "medium", "large"];

const label = (size: string) => size.toUpperCase();
</script>

<script setup lang="ts">
import { ref } from "@mana-js/mana";

const size = ref(SIZES[1]);
</script>

<template>
  <select class="size" m-model="size">
    <option m-for="option in SIZES" :key="option" :value="option">{{ label(option) }}</option>
  </select>
</template>
```

<!-- test
assert.equal(document.querySelector(".size").value, "medium");
assert.equal(text(".size option"), "SMALL");
-->

`await` at the top of `<script setup>` isn't supported: `setup()` returns what the template uses straight
away. Load data with [`resource()`](03-reactivity.md) instead.

## Scoped styles

A `scoped` style's selectors are rewritten to require an attribute that only this component's elements
carry: `data-m-` and a hash of the file's path. So `.greeting` above becomes `.greeting[data-m-…]`, and a
`.greeting` anywhere else in the app isn't touched.

A few things to know:

- **A child component's root element** carries its parent's mark as well as its own, so the parent can
  style where its child sits (`.sidebar .card` reaches the `Card` at the sidebar's root). Elements inside
  the child don't carry it.
- **`:deep()`** reaches into children: `.form :deep(input)` styles any `input` inside `.form`, whichever
  component made it.
- **Slot content** belongs to the template that wrote it, so that component's scoped styles apply to it.
- **Specificity.** A scoped selector has one attribute more than it's written with, so it beats a global
  rule it would otherwise tie with. A global rule meant to win (a narrow-screen override, say) has to go in
  the same file, or be more specific.
- Rules inside `@media`, `@supports`, `@container`, `@layer` and `@starting-style` are scoped too;
  `@keyframes`, `@font-face` and `@page` are left as written. `:global()`, `:slotted()` and CSS nesting
  aren't handled: a rule nested inside another is kept as written.

## While developing

Vite's server compiles `.mana` files as they're requested. When you save one, a change to its styles
applies in place; a change to its template or script reloads the page.

A mistake in a template shows as Vite's error overlay, pointing at the file, line and column:
`src/Broken.mana:3:8: Expected </p> but found </b>.`

## Type checking

Vite strips TypeScript without checking it, and `tsc` can't read `.mana` files. `mana-tsc` checks the
whole project instead, `.mana` scripts included, the way `tsc --noEmit` would. Run it before building:

```json
{
  "scripts": {
    "build": "mana-tsc && vite build"
  }
}
```

It reads the `tsconfig.json` where it's run (`mana-tsc -p other/tsconfig.json` for another), prints
problems as `tsc` does, at the line and column in the `.mana` file, and exits with 1 if there's an error.
A `.mana` import is typed as the component the file exports, so its props are checked where it's used.
`mana-tsc` uses TypeScript 7's API, so install `typescript@~7.0.2` in the project; without it, it says so
and exits with 2.

Add `"@mana-js/mana/client"` to `types` in `tsconfig.json`, so other tools (and your editor) know what a
`.mana` import is.

### Templates

In a file whose script is TypeScript (a `<script setup lang="ts">`, or a `<script lang="ts">` exporting
`defineComponent()`), and in a file that's only a template, `mana-tsc` checks the template too:

- every name an expression uses: what `setup()` returns (refs and computed values unwrapped), the props,
  `$attrs`, `$emit` and `$slots`, and the globals a template has;
- `m-for`'s aliases, typed by what they iterate: an array's items, a number's counts, an object's values
  and keys, a `Map`'s entries;
- `m-model`'s target, which must be something the template can write (a ref, a writable computed, a
  model, a reactive's property; not a computed value or a prop);
- a component's tag: one the file doesn't import, register in `components` or have registered app-wide
  is an error (a tag an element goes by, such as `<Button>`, or a custom element's, such as `<date-picker>`,
  isn't);
- its props: each bound value against the prop's type, and the required ones given;
- its events: a function gets what the event's typed arguments say, and statements get the first as
  `$event`; an element's listener gets the DOM event (`@keydown` a `KeyboardEvent`), whose `target` is the
  element on an `<input>`, `<select>` or `<textarea>` (`$event.target.value` needs no cast).

What an `m-if` checks narrows what's inside it, its listeners' statements included: in
`<p m-if="user"><button @click="greet(user.name)">`, `user` isn't null.

```html Total.mana
<script setup lang="ts">
defineProps<{ amount: number }>();
</script>

<template><p>{{ amount.toFixed(2) }}</p></template>
```

`<Total amount="3" />` is reported (a plain attribute passes the string `"3"`), as is `<Total />`, and
`{{ amout }}` in its own template.

Components registered app-wide with `app.component()` aren't known to TypeScript. Declare them, as the
router declares `RouterLink` and `RouterView`:

```ts
import type Badge from "./Badge.mana";

declare module "@mana-js/mana" {
  interface ManaComponents {
    Badge: typeof Badge;
  }
}
```

Some things aren't checked yet: an element's attributes, a slot's props (`any` in the content that fills
it), and the arguments of events a component declares by name only (`emits: ["rated"]`, `any`). A file with
a plain JavaScript `<script>` isn't checked. What the check misses, Mana still warns about when the page
runs.

## The compiler

The plugin is a thin layer over Mana's compiler, which other tools can use too. It's at
`@mana-js/mana/compiler`, and runs in Node:

```js
import { compile, CompileError } from "@mana-js/mana/compiler";

const compiled = compile(`
<template>
  <p>Hello</p>
</template>

<style scoped>
p { color: teal; }
</style>
`, { file: "src/Hello.mana" });

console.log(compiled.mark); // logs data-m-a9d88a5b
console.log(compiled.styles[0].trim()); // logs p[data-m-a9d88a5b] { color: teal; }

try {
  compile("<template>\n  <p>Hello</b>\n</template>\n", { file: "src/Broken.mana" });
} catch(error) {
  if(error instanceof CompileError)
    console.log(error.message, error.line, error.column); // logs src/Broken.mana:2:11: Expected </p> but found </b>. 2 11
}
```

`compile(source, { file })` gives the file's parts: `template` (its text, checked), `script` (its `lang`
and `text`), `styles` (each one's CSS, scoped ones rewritten) and `mark`. A mistake is a `CompileError`
with `file`, `line`, `column` and `description`. `componentModule(compiled)` writes the JavaScript module
a `.mana` file becomes, as the Vite plugin serves it.

## Editors

Mana's VS Code extension highlights `.mana` files. The template is coloured as Mana reads it, with
directive values and `{{ }}` as TypeScript, and the script and styles use VS Code's own TypeScript and CSS
grammars. It's in a repository of its own, `mana-vscode`: download the `.vsix` from a release there, then
install it:

```sh
code --install-extension mana-0.1.0.vsix
```

It only adds colours: there's no completion or error checking in templates yet. For Emmet in templates,
add `"emmet.includeLanguages": { "mana": "html" }` to VS Code's settings.
