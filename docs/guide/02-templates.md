# Templates

A template is HTML with two additions: `{{ }}` puts a value in the text, and attributes starting with `m-`
(or their shorthands `:`, `@` and `#`) are **directives**, which tie the markup to the component's state.
Mana reads templates itself, so they keep their case and can close any tag with `/>`.

The samples here are `.mana` files (see [Single-file components](05-single-file-components.md)). The same
template works as a `template` string, or in the page without a build step.

## Text

`{{ }}` shows the value of a JavaScript expression, and keeps it current:

```html Greeting.mana
<script lang="ts">
import { defineComponent, ref } from "@mana-js/mana";

export default defineComponent({
  setup() {
    const name = ref("Ama");
    const tags = ["new", "paid"];

    return {
      name,
      tags,
      missing: null,
    };
  },
});
</script>

<template>
  <p>Hello, {{ name.toUpperCase() }}!</p>
  <p>Tags: {{ tags }}</p>
  <p>Missing: {{ missing }}</p>
</template>
```

<!-- test
assert.equal(text(), 'Hello, AMA! Tags: [ "new", "paid" ] Missing:');
-->

`null` and `undefined` show nothing; arrays and plain objects show as JSON, indented; anything else is
turned into text as `String()` would. A ref (here `name`) is read without `.value`: templates unwrap refs for you.

### Expressions

Anything in `{{ }}` or a directive is JavaScript: every operator (`+=`, `??=`, `in`, `instanceof`, the
comma…), calls, optional chaining, functions and arrow functions, template literals, regular expressions,
`new`, spread and destructuring, and object literals with computed keys, methods and getters. A handler
can hold statements too: `let` and `const`, `if`, `switch`, loops and labels, `try`, `return`.

```html Expressions.mana
<script lang="ts">
import { defineComponent, ref } from "@mana-js/mana";

export default defineComponent({
  setup() {
    return {
      first: "Ama",
      last: "Mensah",
      prices: [4.5, 12, 3.25],
      user: ref<{ email: string } | null>(null),
    };
  },
});
</script>

<template>
  <p>{{ `${first} ${last}` }}</p>
  <p>{{ prices.map((price) => price.toFixed(2)).join(", ") }}</p>
  <p>{{ Math.max(...prices) }}</p>
  <p>{{ user?.email ?? "No user" }}</p>
  <p>{{ "email" in (user ?? {}) ? "Has an email" : "No email" }}</p>
  <p>{{ /^[A-Z]/.test(last) ? "Capitalised" : "Lower case" }}</p>
</template>
```

<!-- test
assert.equal(text(), "Ama Mensah 4.50, 12.00, 3.25 12 No user No email Capitalised");
-->

A few parts of JavaScript aren't there: `async` and `await`, `class`, `var`, generators, and destructuring
in an assignment (`[a, b] = pair`; in `let` and `const` it works). `this` only means something inside a
function written in the template, such as an object's method. Write anything that needs more in
`setup()`, which is plain TypeScript, and call it from the template: a handler can call an async
function, and Mana reports it if the promise it returns rejects.

An expression sees what `setup()` returns, the component's props, and a short list of globals: `Array`,
`BigInt`, `Boolean`, `Date`, `Error`, `Infinity`, `Intl`, `JSON`, `Map`, `Math`, `NaN`, `Number`,
`Object`, `RegExp`, `Set`, `String`, `Symbol`, `console`, `decodeURI`, `decodeURIComponent`, `encodeURI`,
`encodeURIComponent`, `isFinite`, `isNaN`, `parseFloat`, `parseInt` and `undefined`. Nothing else on
`window` is reachable. A name it can't find is `undefined`, with a warning.

Mana evaluates expressions by walking them, without `eval` or `new Function`, so templates work under a
strict Content-Security-Policy. An expression that throws is reported in the console, and only that
binding is affected: the rest of the page keeps working.

HTML entities work wherever the browser would decode them: `&amp;`, `&lt;`, `&quot;`, `&nbsp;` and the
rest, in text and in attribute values, before an expression is read.

## Attributes

`:name="expression"` (short for `m-bind:name`) sets an attribute from an expression, and keeps it current:

```html Attributes.mana
<script lang="ts">
import { defineComponent, ref } from "@mana-js/mana";

export default defineComponent({
  setup() {
    return {
      busy: ref(true),
      title: ref<string | null>(null),
      id: 7,
    };
  },
});
</script>

<template>
  <button :disabled="busy" :title="title" :aria-busy="busy" @click="busy = false">Save</button>
  <a :href="`/invoices/${id}`">Invoice {{ id }}</a>
</template>
```

<!-- test
const button = document.querySelector("button");
assert.equal(button.getAttribute("disabled"), "");
assert.equal(button.hasAttribute("title"), false);
assert.equal(button.getAttribute("aria-busy"), "true");
assert.equal(document.querySelector("a").getAttribute("href"), "/invoices/7");
button.disabled = false;
await click("button");
assert.equal(button.hasAttribute("disabled"), false);
assert.equal(button.getAttribute("aria-busy"), "false");
-->

The rules are Vue 3's:

- `null` and `undefined` remove the attribute.
- A boolean attribute (`disabled`, `hidden`, `required`, `checked`…) is removed by `false` and added by
  anything else.
- Anything else is turned into text, so `aria-busy` gets `"false"`, which it needs, and `0` gives `"0"`.
- `value`, `checked`, `selected`, `muted` and `indeterminate` are set as properties, since after the user
  has interacted the attribute only holds the default.

`:[name]="value"` takes the attribute's name from an expression too.

### Classes and styles

`:class` and `:style` add to the `class` and `style` written beside them:

```html Classes.mana
<script lang="ts">
import { defineComponent, ref } from "@mana-js/mana";

export default defineComponent({
  setup() {
    return {
      active: ref(true),
      size: ref(18),
    };
  },
});
</script>

<template>
  <p class="note" :class="{ active, muted: !active }">One</p>
  <p :class="['note', active ? 'active' : null, ['large']]">Two</p>
  <p style="color: red" :style="{ fontSize: `${size}px`, '--gap': '4px' }">Three</p>
  <p :class="{ [`size-${size}`]: true }">Four</p>
</template>
```

<!-- test
const [one, two, three, four] = document.querySelectorAll("p");
assert.equal(one.className, "note active");
assert.equal(two.className, "note active large");
assert.equal(three.getAttribute("style"), "color: red; font-size: 18px; --gap: 4px;");
assert.equal(four.className, "size-18");
-->

- `:class` takes a string, an object (the keys whose values are truthy) or an array of either, nested
  arrays included.
- `:style` takes a string, an object or an array (later items win). Object keys can be camelCase
  (`fontSize`), and custom properties (`--gap`) stay as written. A value can end in `!important`, and
  `null`, `undefined`, `false` and `""` are left out.

Mana changes only the classes and properties that differ from last time, so classes added by other code
(a transition, say) stay.

### Several at once

`m-bind="object"` sets an attribute for each key. Function values whose keys look like `onClick` become
listeners:

```html Spread.mana
<script lang="ts">
import { defineComponent, ref } from "@mana-js/mana";

export default defineComponent({
  setup() {
    const clicks = ref(0);

    return {
      clicks,
      link: {
        href: "/help",
        target: "_blank",
        onClick: (event: Event) => {
          event.preventDefault();
          clicks.value++;
        },
      },
    };
  },
});
</script>

<template>
  <a m-bind="link">Help</a>
  <p>{{ clicks }}</p>
</template>
```

<!-- test
const link = document.querySelector("a");
assert.equal(link.getAttribute("href"), "/help");
assert.equal(link.getAttribute("target"), "_blank");
await click("a");
assert.equal(text("p"), "1");
-->

## Events

`@event="handler"` (short for `m-on:event`) listens for an event. The value can name a function, which is
called with the event, or be code to run, with the event as `$event`:

```html Counter.mana
<script lang="ts">
import { defineComponent, ref } from "@mana-js/mana";

export default defineComponent({
  setup() {
    const count = ref(0);
    const last = ref("");

    function add(event: MouseEvent) {
      count.value += event.shiftKey ? 10 : 1;
    }

    return {
      count,
      last,
      add,
    };
  },
});
</script>

<template>
  <button class="add" @click="add">Add</button>
  <button class="reset" @click="count = 0, last = $event.type">Reset</button>
  <p>{{ count }} {{ last }}</p>
</template>
```

<!-- test
await click(".add");
await click(".add");
assert.equal(text("p"), "2");
await click(".reset");
assert.equal(text("p"), "0 click");
-->

A handler runs as one batch: however many values it changes, the page updates once, when it finishes. If
it throws, or returns a promise that rejects, the error is reported in the console.

A handler can be a whole function body, its statements separated by `;`: `let` and `const`, `if`,
`switch`, loops, `try`/`catch`, `return`. Keep long ones in `setup()`, where they can be tested and typed.

### Modifiers

Modifiers follow the event name, after a dot, and apply in the order written:

| Modifier | What it does |
| --- | --- |
| `.prevent` | Calls `preventDefault()` |
| `.stop` | Calls `stopPropagation()` |
| `.self` | Only when the event started on this element, not a child |
| `.once` | Removes the listener after the first event |
| `.capture` | Listens in the capture phase |
| `.passive` | Promises not to call `preventDefault()` |
| `.enter`, `.tab`, `.delete`, `.esc`, `.space`, `.up`, `.down` | Only for that key |
| `.page-down`, `.f2`… | Any other key, by its `event.key` in kebab-case |
| `.ctrl`, `.alt`, `.shift`, `.meta` | Only while that key is held |
| `.exact` | Only with exactly the system keys named held |
| `.left`, `.middle`, `.right` | Only for that mouse button (for key events, those arrow keys) |

```html Search.mana
<script lang="ts">
import { defineComponent, ref } from "@mana-js/mana";

export default defineComponent({
  setup() {
    return {
      query: ref(""),
      searched: ref(""),
    };
  },
});
</script>

<template>
  <form @submit.prevent="searched = query">
    <input m-model="query" @keydown.esc="query = ''">
    <button>Search</button>
  </form>
  <p>{{ searched }}</p>
</template>
```

<!-- test
await input("input", "invoices");
document.querySelector("form").dispatchEvent(new window.Event("submit", { cancelable: true }));
await settle();
assert.equal(text("p"), "invoices");
await key("input", "Escape");
assert.equal(document.querySelector("input").value, "");
-->

`m-on="{ click: open, focus: track }"` adds several listeners at once (modifiers don't apply), and
`@[name]="handler"` takes the event's name from an expression.

## Conditions

`m-if` shows an element only while its expression is truthy. `m-else-if` and `m-else` must follow it
directly; only whitespace and comments can come between them.

```html Status.mana
<script lang="ts">
import { defineComponent, ref } from "@mana-js/mana";

export default defineComponent({
  setup() {
    return { balance: ref(0) };
  },
});
</script>

<template>
  <p m-if="balance > 0">In credit</p>
  <p m-else-if="balance < 0">Overdrawn</p>
  <p m-else>Settled</p>

  <button @click="balance -= 5">Spend</button>
</template>
```

<!-- test
assert.equal(text("p"), "Settled");
await click("button");
assert.equal(text("p"), "Overdrawn");
-->

The branch that's shown is built when it's shown and taken down when it's hidden, components and all, so a
component inside starts afresh each time. To hide something while keeping it, bind `hidden` instead:
`<p :hidden="!open">`. (Mana has no `m-show`.)

To show or hide several elements at once without wrapping them, put the condition on a `<template>`, which
renders only its content:

```html Details.mana
<script lang="ts">
import { defineComponent, ref } from "@mana-js/mana";

export default defineComponent({
  setup() {
    return { open: ref(false) };
  },
});
</script>

<template>
  <button @click="open = !open">Details</button>
  <template m-if="open">
    <dt>Terms</dt>
    <dd>30 days</dd>
  </template>
</template>
```

<!-- test
assert.equal(text(), "Details");
await click("button");
assert.equal(text(), "Details Terms 30 days");
-->

## Lists

`m-for` repeats an element for each item of a list. Give each row a `:key` that identifies its item, so
that when the list changes, rows that remain keep their elements and state, and only move:

```html Contacts.mana
<script lang="ts">
import { defineComponent, reactive } from "@mana-js/mana";

export default defineComponent({
  setup() {
    const contacts = reactive([
      { id: 1, name: "Ama" },
      { id: 2, name: "Kofi" },
    ]);

    function add() {
      contacts.push({ id: contacts.length + 1, name: "Esi" });
    }

    return {
      contacts,
      add,
    };
  },
});
</script>

<template>
  <ol>
    <li m-for="(contact, index) in contacts" :key="contact.id">{{ index + 1 }}. {{ contact.name }}</li>
  </ol>
  <button @click="add">Add</button>
</template>
```

<!-- test
const rows = () => [...document.querySelectorAll("li")].map((row) => row.textContent);
assert.deepEqual(rows(), ["1. Ama", "2. Kofi"]);
const first = document.querySelector("li");
await click("button");
assert.deepEqual(rows(), ["1. Ama", "2. Kofi", "3. Esi"]);
assert.equal(document.querySelector("li"), first);
-->

`m-for` reads several kinds of list, with `in` or `of`:

- an array, a `Set` or any other iterable: `item in list`, `(item, index) in list`;
- a `Map`: `(value, key, index) in map`;
- a plain object: `(value, key, index) in object`;
- a number, counting from 1: `n in 3`;
- a string, by character.

Aliases can be destructured, so `({ id, name }, index) in contacts` works.

```html Ranges.mana
<script lang="ts">
import { defineComponent } from "@mana-js/mana";

export default defineComponent({
  setup() {
    return {
      rates: new Map([["standard", 20], ["reduced", 5]]),
      people: [{ id: 1, name: "Ama" }, { id: 2, name: "Kofi" }],
    };
  },
});
</script>

<template>
  <p><span m-for="n in 3">{{ n }}</span></p>
  <p><span m-for="(rate, name) in rates">{{ name }} {{ rate }}% </span></p>
  <p><span m-for="{ id, name } in people" :key="id">{{ name }} </span></p>
</template>
```

<!-- test
const [numbers, rates, people] = document.querySelectorAll("p");
assert.equal(numbers.textContent, "123");
assert.equal(rates.textContent, "standard 20% reduced 5% ");
assert.equal(people.textContent, "Ama Kofi ");
-->

`<template m-for>` repeats several elements without a wrapper. When `m-if` and `m-for` are on the same
element, `m-if` is decided first, so it can't use the row's item. To filter rows, put `m-if` on an element
inside, or filter the list in a computed value.

## Forms

`m-model` ties a form control to a value, both ways: the control shows the value, and changing the control
changes the value.

```html Signup.mana
<script lang="ts">
import { defineComponent, reactive } from "@mana-js/mana";

export default defineComponent({
  setup() {
    const form = reactive({
      name: "",
      age: 0,
      plan: "basic",
      terms: false,
      topics: ["news"],
    });

    return { form };
  },
});
</script>

<template>
  <input class="name" m-model.trim="form.name">
  <input class="age" type="number" m-model.number="form.age">

  <select m-model="form.plan">
    <option value="basic">Basic</option>
    <option value="pro">Pro</option>
  </select>

  <label><input class="terms" type="checkbox" m-model="form.terms"> I agree</label>

  <label><input type="checkbox" value="news" m-model="form.topics"> News</label>
  <label><input class="offers" type="checkbox" value="offers" m-model="form.topics"> Offers</label>

  <p>{{ form }}</p>
</template>
```

<!-- test
await input(".name", "  Ama ");
await input(".age", "34");
const select = document.querySelector("select");
select.value = "pro";
select.dispatchEvent(new window.Event("change", { bubbles: true }));
await click(".terms");
await click(".offers");
assert.deepEqual(JSON.parse(text("p")), { name: "Ama", age: 34, plan: "pro", terms: true, topics: ["news", "offers"] });
-->

What `m-model` does depends on the control:

- **Text fields and `<textarea>`** give their text, on every `input` event.
- **A checkbox** gives `true` or `false`. Bound to an array or a `Set`, it adds or removes its own
  `value` instead. `:true-value` and `:false-value` change what it gives.
- **A radio button** gives its `value` when it's chosen.
- **A `<select>`** gives the chosen option's `value`, or an array of them with `multiple`.

A bound `:value` on a checkbox, radio button or option keeps its type, so options can stand for numbers or
objects: `<option m-for="account in accounts" :value="account">`.

Modifiers: `.lazy` updates on `change` instead of `input`, `.trim` trims the text, and `.number` turns it
into a number when it looks like one.

### Dialogs

`m-model` on a `<dialog>` opens it with `showModal()` when the value is true, and closes it when it's
false. When the browser closes it (Escape, or a `<form method="dialog">`), the value becomes false. The
browser handles focus, the backdrop and making the page behind it inert. The `closedby` attribute decides
how it can be dismissed: `any` (Escape or a click on the backdrop), `closerequest` (Escape) or `none`.

```html Confirm.mana
<script lang="ts">
import { defineComponent, ref } from "@mana-js/mana";

export default defineComponent({
  setup() {
    return { confirming: ref(false) };
  },
});
</script>

<template>
  <button @click="confirming = true">Delete</button>

  <dialog m-model="confirming" closedby="any">
    <p>Delete this invoice?</p>
    <form method="dialog">
      <button>Cancel</button>
    </form>
  </dialog>
</template>
```

<!-- test
const dialog = document.querySelector("dialog");
dialog.showModal ??= function() { this.setAttribute("open", ""); };
dialog.close ??= function() { this.removeAttribute("open"); this.dispatchEvent(new window.Event("close")); };
await click("button");
assert.equal(dialog.hasAttribute("open"), true);
dialog.close();
await settle();
assert.equal(dialog.hasAttribute("open"), false);
-->

## SVG

SVG works inside a template as it does in HTML. Inside an `<svg>`, SVG's own elements are made as SVG, in
their own case (`linearGradient`, `clipPath`), and `<foreignObject>` switches back to HTML.

```html Bar.mana
<script lang="ts">
import { defineComponent } from "@mana-js/mana";

export default defineComponent({
  setup() {
    return { values: [3, 7, 5] };
  },
});
</script>

<template>
  <svg viewBox="0 0 30 10" width="300">
    <rect m-for="(value, index) in values" :x="index * 10" :y="10 - value" width="8" :height="value" />
  </svg>
</template>
```

<!-- test
const rects = document.querySelectorAll("rect");
assert.equal(rects.length, 3);
assert.equal(rects[1].namespaceURI, "http://www.w3.org/2000/svg");
assert.equal(rects[1].getAttribute("height"), "7");
-->

## What's left out

Mana has no `m-show` (bind `hidden` instead), no `m-html`, and no `m-text`, `m-once` or `m-memo`. Write
`m-cloak` on a mount target whose template is in the page, with CSS that hides `[m-cloak]`; Mana removes
it once the app is mounted (see [Getting started](01-getting-started.md)).

Components, slots and template refs have pages of their own: see [Components](04-components.md).
