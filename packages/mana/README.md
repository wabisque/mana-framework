# Mana

Mana is a framework for building web apps, written in TypeScript. It will feel familiar if you know Vue 3:
HTML templates with `{{ }}` and `m-` directives, components with `setup()`, refs and computed values. Its
reactivity is fine-grained, with no virtual DOM: a change updates only the elements that depend on it.

```html src/Counter.mana
<script lang="ts">
import { computed, defineComponent, ref } from "@mana-js/mana";

export default defineComponent({
  props: {
    step: { type: Number, default: 1 },
  },
  setup(props) {
    const count = ref(0);
    const even = computed(() => count.value % 2 == 0);

    return {
      count,
      even,
      add: () => count.value += props.step,
    };
  },
});
</script>

<template>
  <button @click="add">Add {{ step }}</button>
  <p :class="{ even }">{{ count }} is {{ even ? "even" : "odd" }}</p>
</template>

<style scoped>
.even {
  font-weight: bold;
}
</style>
```

<!-- test
await click("button");
assert.equal(text("p"), "1 is odd");
await click("button");
assert.equal(text("p"), "2 is even");
assert.equal(document.querySelector("p").className, "even");
-->

It includes:

- **Templates** with conditions, lists, two-way binding for forms and dialogs, slots, and JavaScript
  expressions that are evaluated without `eval`, so they work under a strict Content-Security-Policy.
- **Single-file components** (`.mana` files) with scoped styles, compiled by a Vite plugin and
  type-checked by `mana-tsc`.
- **A router** with Laravel-style routes: `{id}` parameters, `where` constraints, names and middleware,
  nested layouts, lazy pages and pages kept alive.
- **Stores** for shared state, with persistence, and a typed **event bus**.
- **Console tools** for inspecting components and stores while developing.
- **A build for pages without a bundler**, as a single script.

## Installing

`@mana-js/mana` is a private package, published to npm under the `mana-js` organisation. With a token from an
account in it, in your environment as `NPM_TOKEN`, add an `.npmrc` to your project:

```ini
@mana-js:registry=https://registry.npmjs.org/
//registry.npmjs.org/:_authToken=${NPM_TOKEN}
```

```sh
npm install @mana-js/mana
```

Then follow [Getting started](../../docs/guide/01-getting-started.md) to set up a Vite project, or to use
Mana in a page without a build step.

## The guide

1. [Getting started](../../docs/guide/01-getting-started.md)
2. [Templates](../../docs/guide/02-templates.md)
3. [Reactivity](../../docs/guide/03-reactivity.md)
4. [Components](../../docs/guide/04-components.md)
5. [Single-file components](../../docs/guide/05-single-file-components.md)
6. [The router](../../docs/guide/06-router.md)
7. [Stores](../../docs/guide/07-stores.md)
8. [App events](../../docs/guide/08-events.md)
9. [Builds and tools](../../docs/guide/09-builds-and-tools.md)

Every code sample in this README and the guide is run against the package by its own tests
(`tests/guide.test.mjs`), so they show what Mana does.

`@mana-js/mana` is Mana's packages together — reactivity, the parser, the runtime, the router, stores,
events and the compiler — and an app needs only it.
[Builds and tools](../../docs/guide/09-builds-and-tools.md#what-the-package-has) lists what each holds,
for a tool that needs one part.

## Support

Mana runs in browsers from about 2023 on (Chrome and Edge 119, Firefox 121, Safari 17). Its tools need
Node 22 or later, and `mana-tsc` needs TypeScript 7.

## Licence

Mana is private for now (`UNLICENSED`): it isn't licensed for use outside its own projects. Its licence is
settled before it's released publicly.
