# Builds and tools

## Development and production

Mana comes in two builds:

- **Development** warns about mistakes (a misspelt name in a template, a prop of the wrong type, a
  component it can't find) and puts its [console tools](#the-console-tools) on the page.
- **Production** leaves both out, so it's smaller and does less. Errors are still reported: an expression
  that throws, or a handler whose promise rejects, still shows in the console.

Which one you get is decided by the `production` export condition, which bundlers set themselves:

- **Vite** uses development for `vite` (its server) and production for `vite build`. Nothing to set.
- **Other bundlers** need the `production` condition in their resolve options for a production build
  (Rolldown's and webpack's `conditionNames`, esbuild's `conditions`).
- **Node** gets development, unless it's run with `--conditions=production`.
- **Without a bundler**, pick the file: `mana.global.prod.js` or `mana.esm.prod.js` (see below).

## Files for pages without a build

`node_modules/@mana-js/mana/dist/` has Mana as single files, for pages that load it with a `<script>` tag
(see [Getting started](01-getting-started.md#without-a-build-step)):

| File | What it is | Size (gzipped) |
| --- | --- | --- |
| `mana.global.js` | A script that sets `window.Mana`, development build | 56 KB |
| `mana.global.prod.js` | The same, production build, minified | 40 KB |
| `mana.esm.js` | An ES module, development build | 55 KB |
| `mana.esm.prod.js` | The same, production build, minified | 40 KB |

They hold everything `@mana-js/mana` exports, the router, stores and events included, but not the compiler
or the Vite plugin, which are for build tools. An app built with Vite only includes what it uses: one
without the router or stores comes to about 33 KB gzipped, and reactivity on its own to about 4 KB.

## What runs where

- **Browsers:** those from about 2023 on: Chrome and Edge 119, Firefox 121 and Safari 17, and later.
- **Node:** 22 or later, for the compiler, the Vite plugin and `mana-tsc`.
- **TypeScript:** `mana-tsc` needs TypeScript 7 (`typescript@~7.0.2`). Mana's own types work with
  TypeScript 6 too, for projects that only use `tsc`.

## What the package has

| Import | What it's for |
| --- | --- |
| `@mana-js/mana` | Everything an app uses: `createApp`, reactivity, components, the router, stores, events |
| `@mana-js/mana/vite` | The Vite plugin, `mana()` |
| `@mana-js/mana/compiler` | `compile()`, for tools that read `.mana` files |
| `@mana-js/mana/client` | Types for `.mana` imports, for `tsconfig.json`'s `types` |
| `@mana-js/mana/dist/…` | The single files above |

`mana-tsc` is the package's command for [type checking](05-single-file-components.md#type-checking).

`@mana-js/mana` is Mana's packages together, and an app needs only it. Each is published on its own as
well, for a tool that needs one part:

| Package | What it has |
| --- | --- |
| `@mana-js/reactivity` | Refs, reactive objects, computed values, effects, watchers and resources |
| `@mana-js/parser` | The parsers for templates, template expressions and `.mana` files |
| `@mana-js/runtime` | Applications, components, injection, lifecycle hooks and the renderer |
| `@mana-js/router` | The router |
| `@mana-js/store` | Stores and their persistence |
| `@mana-js/events` | The event bus |
| `@mana-js/compiler` | `compile()`, the Vite plugin (`@mana-js/compiler/vite`) and `mana-tsc` |
| `@mana-js/shared` | The helpers they share |

What a package exports at `./internal/…` is for the other packages, and can change in any release.

## The console tools

In the development build, the page has `__MANA__` for the browser's console:

- **`__MANA__.tree()`** logs every app's components as a tree, each with its props and state.
- **`__MANA__.inspect(element)`** logs and returns the component that rendered an element: a selector, or
  `$0` for the element selected in the browser's Elements panel.
- **`__MANA__.stores()`** logs each app's stores, with their state and getters, and returns them by name.

What they return stays current, and it works both ways: setting a value on it changes the app.

```html Counter.mana
<script lang="ts">
import { defineComponent, ref } from "@mana-js/mana";

export default defineComponent({
  setup() {
    return { count: ref(0) };
  },
});
</script>

<template>
  <p>{{ count }}</p>
</template>
```

<!-- test
const counter = __MANA__.inspect("p");
assert.equal(counter.state.count, 0);
counter.state.count = 5;
await settle();
assert.equal(text("p"), "5");
-->

In the console, `__MANA__.inspect("p").state.count = 5` sets the counter's `count` to 5, and the page
shows it.

## Testing an app

Your app's tests can run in Node, with [jsdom](https://github.com/jsdom/jsdom) for the page. Node can't
read `.mana` files by itself, so register a module hook that compiles them as they're imported, as the
Vite plugin does:

```js tests/support/mana.mjs
import { compile, componentModule, filePart, partSource } from "@mana-js/mana/compiler";
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { relative } from "node:path";
import { fileURLToPath } from "node:url";

registerHooks({
  load(url, context, nextLoad) {
    const address = new URL(url);

    if(address.protocol != "file:" || !address.pathname.endsWith(".mana"))
      return nextLoad(url, context);

    const path = fileURLToPath(address);
    const compiled = compile(readFileSync(path, "utf8"), { file: relative(process.cwd(), path) });
    const part = filePart(address.search.slice(1));

    // The file itself, which imports its script and styles as parts of it.
    if(!part) {
      return {
        format: "module",
        source: componentModule(compiled),
        shortCircuit: true,
      };
    }

    return {
      format: part.type == "script" && compiled.script?.lang == "ts" ? "module-typescript" : "module",
      source: part.type == "style" ? "" : partSource(compiled, part) ?? "",
      shortCircuit: true,
    };
  },
});
```

<!-- test
await load("tests/support/mana.mjs");
const { createApp } = await import("@mana-js/mana");
const { default: Counter } = await load("Counter.mana");
createApp(Counter).mount("#app");
assert.equal(text("p"), "0");
-->

Load it before the tests, with Node's own test runner:

```json
{
  "scripts": {
    "test": "node --import ./tests/support/mana.mjs --test \"tests/**/*.test.mjs\""
  }
}
```

A test then puts jsdom's `window` and `document` (and the DOM classes, such as `HTMLElement` and `Node`)
on `globalThis`, imports a component, mounts it, and checks the page, much as the samples in this guide
are checked.
