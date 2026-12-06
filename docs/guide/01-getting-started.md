# Getting started

Mana is a framework for building web apps, written in TypeScript. If you know Vue 3, most of it will feel
familiar. You write HTML templates with `{{ }}` and attributes starting with `m-`. A `setup()` function
returns the state those templates use. Changes to that state update the page directly. There's no virtual
DOM.

You can use Mana in two ways:

- **With a build tool.** Components live in `.mana` files, compiled by Vite. This is how apps are meant to
  be built.
- **Without one.** A page loads one script and writes its template in its own HTML. This is good for small
  pages and for trying things out.

Both need the package, so start there.

## Installing

`@mana-js/mana` is a private package on npm, so installing it needs a token from an account in the `mana-js`
organisation. Put the token in your environment as `NPM_TOKEN`, and add an `.npmrc` beside your project's
`package.json`:

```ini
@mana-js:registry=https://registry.npmjs.org/
//registry.npmjs.org/:_authToken=${NPM_TOKEN}
```

Then install it:

```sh
npm install @mana-js/mana
```

Mana runs in every current browser from about 2023 on (Chrome and Edge 119, Firefox 121, Safari 17 and
later), and its tools
need Node 22 or later.

## Without a build step

The package's `dist/` folder has Mana as one file. `mana.global.js` gives the page a global named `Mana`.
Copy it from `node_modules/@mana-js/mana/dist/` to sit beside your page:

```html
<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8">
    <title>Hello</title>

    <style>
      [m-cloak] { display: none; }
    </style>
  </head>

  <body>
    <div id="app" m-cloak>
      <p>{{ greeting }}, {{ name }}!</p>

      <input m-model="name">
    </div>

    <script src="mana.global.js"></script>
    <script>
      const { createApp, ref } = Mana;

      createApp({
        setup() {
          const name = ref("Ama");

          return {
            greeting: "Hello",
            name,
          };
        },
      }).mount("#app");
    </script>
  </body>
</html>
```

<!-- test
assert.equal(text(), "Hello, Ama!");
assert.equal(document.querySelector("#app").hasAttribute("m-cloak"), false);
await input("input", "Kofi");
assert.equal(text(), "Hello, Kofi!");
-->

The component passed to `createApp()` has no template, so Mana uses the HTML inside `#app` as its template.
`m-cloak` hides that HTML until Mana has rendered it, then Mana removes the attribute.

Typing in the field changes `name`, and the paragraph follows. `name` is a **ref**: a value that Mana tracks.
[Reactivity](03-reactivity.md) explains how that works.

There's also an ES module build, `mana.esm.js`, which exports the same names:

```html
<!doctype html>
<html lang="en">
  <body>
    <div id="app">
      <button @click="count++">Clicked {{ count }} times</button>
    </div>

    <script type="module">
      import { createApp, ref } from "./mana.esm.js";

      createApp({
        setup() {
          return { count: ref(0) };
        },
      }).mount("#app");
    </script>
  </body>
</html>
```

<!-- test
assert.equal(text(), "Clicked 0 times");
await click("button");
assert.equal(text(), "Clicked 1 times");
-->

Each file has a production version, `mana.global.prod.js` and `mana.esm.prod.js`. It's smaller, and it
leaves out Mana's warnings and console tools. [Builds and tools](09-builds-and-tools.md) says more.

### Writing a template in the page

The browser reads the page's HTML before Mana does, and that affects how you write the template:

- **Close component tags.** Write `<Hello name="Ama"></Hello>`, not `<Hello name="Ama" />`. The browser
  doesn't treat `/>` as closing a tag it doesn't know, so everything after it would end up inside `Hello`.
- **Use kebab-case for component tags.** The browser lowercases tag names, so `<TextField>` arrives as
  `<textfield>`. Write `<text-field>`, which finds a component registered as `TextField`.

Neither applies to `.mana` files or to a `template` string, which Mana reads itself.

## With Vite

For a real app, use Vite and write each component in a `.mana` file. Install Vite and TypeScript alongside
Mana:

```sh
npm install @mana-js/mana
npm install --save-dev vite typescript@~7.0.2
```

Add Mana's plugin to `vite.config.ts`:

```ts vite.config.ts
import { mana } from "@mana-js/mana/vite";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [
    mana(),
  ],
});
```

Your page loads the app's entry module:

```html index.html
<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8">
    <title>My app</title>
  </head>

  <body>
    <div id="app"></div>

    <script type="module" src="/src/main.ts"></script>
  </body>
</html>
```

A component has a `<script>`, a `<template>` and, if it needs one, a `<style>`:

```html src/App.mana
<script lang="ts">
import { defineComponent, ref } from "@mana-js/mana";

export default defineComponent({
  setup() {
    const count = ref(0);

    return { count };
  },
});
</script>

<template>
  <button @click="count++">Clicked {{ count }} times</button>
</template>

<style scoped>
button {
  font: inherit;
}
</style>
```

The entry module creates the app and mounts it:

```ts src/main.ts
import { createApp } from "@mana-js/mana";

import App from "./App.mana";

createApp(App).mount("#app");
```

<!-- test src/main.ts
assert.equal(text(), "Clicked 0 times");
await click("button");
await click("button");
assert.equal(text(), "Clicked 2 times");
assert.equal((await load("vite.config.ts")).default.plugins[0].name, "mana");
-->

TypeScript needs to know what a `.mana` import is. Add Mana's client types to `tsconfig.json`:

```json
{
  "compilerOptions": {
    "target": "es2023",
    "module": "esnext",
    "moduleResolution": "bundler",
    "lib": ["ES2023", "DOM"],
    "types": ["@mana-js/mana/client"],
    "strict": true,
    "noEmit": true
  },
  "include": ["src"]
}
```

Then add scripts to `package.json`:

```json
{
  "scripts": {
    "dev": "vite",
    "build": "mana-tsc && vite build"
  }
}
```

`npm run dev` starts Vite's server. `npm run build` checks the project's types, `.mana` files included, with
`mana-tsc`, then builds it into `dist/`. [Single-file components](05-single-file-components.md) covers
`.mana` files in full.

## Next

- [Templates](02-templates.md): text, attributes, events, conditions, lists and forms.
- [Reactivity](03-reactivity.md): refs, reactive objects, computed values, effects and watchers.
- [Components](04-components.md): props, events, slots, and how components fit together.
- [Single-file components](05-single-file-components.md): `.mana` files, scoped styles and type checking.
- [The router](06-router.md): pages, links, guards and middleware.
- [Stores](07-stores.md): state shared across the app.
- [App events](08-events.md): telling the app that something happened.
- [Builds and tools](09-builds-and-tools.md): development and production, the console tools, editors.
