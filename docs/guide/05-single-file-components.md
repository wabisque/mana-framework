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
a good place to say what the component is for. (`<script setup>` isn't supported.)

The samples in this guide show `.mana` files highlighted as HTML. In VS Code, Mana's own extension
highlights them properly (see [Editors](#editors)).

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

It checks scripts, not templates. A template expression that names something `setup()` doesn't return is
found when the page runs: Mana warns about an unknown name in the console.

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

`editors/vscode/` in Mana's repository is a VS Code extension that highlights `.mana` files. The template
is coloured as Mana reads it, with directive values and `{{ }}` as TypeScript, and the script and styles
use VS Code's own TypeScript and CSS grammars. To install it:

```sh
cd editors/vscode
npx @vscode/vsce package --skip-license
code --install-extension mana-0.1.0.vsix
```

It only adds colours: there's no completion or error checking in templates yet. For Emmet in templates,
add `"emmet.includeLanguages": { "mana": "html" }` to VS Code's settings.
