# Mana for VS Code

Highlighting for Mana's single-file components, `.mana` files (F1, F8).

- **The template** is read as Mana reads it. HTML's elements and components look different: a name with a capital or a dash (`<Picker>`, `<Teleport>`, `<router-view>`) is a component. `m-if`, `m-else-if`, `m-else` and `m-for` read as keywords. The value of a directive (`m-model`, `:to`, `@click`, `#option`, `m-on:[name]`, custom ones) and what's inside `{{ }}` are coloured as TypeScript, not as strings. Modifiers (`.prevent`) and character references (`&amp;`) have colours of their own.
- **`<script lang="ts">`** is TypeScript, and `<script>` without `lang` is JavaScript. **`<style>`** and **`<style scoped>`** are CSS. All three use VS Code's own grammars for those languages.

The extension only adds colours. It reports no errors and offers no completion; `mana-tsc` checks the scripts, and the build checks the templates.

## Installing it

This folder is the whole extension. Package it, then install the package:

```sh
cd editors/vscode
npx @vscode/vsce package --skip-license
code --install-extension mana-0.1.0.vsix
```

Without the `code` command, open the Extensions view, then "…" → "Install from VSIX…" and pick `mana-0.1.0.vsix`. Reload the window, and `.mana` files open as Mana.

After changing the grammar, bump `version` in `package.json` and do the same again.

## Optional settings

Emmet's abbreviations in templates:

```json
"emmet.includeLanguages": { "mana": "html" }
```

## How it's made

`syntaxes/mana.tmLanguage.json` is a TextMate grammar, the kind VS Code highlights with. Each rule has a `comment` saying what it matches. The file's blocks are found first. A template's start and end tags, attributes, directives and `{{ }}` are matched by rules of its own, and the TypeScript inside them is handed to VS Code's TypeScript grammar (`source.ts#expression`; an event's value, which may be statements, to all of `source.ts`). A `<template>` inside the template opens and closes as a pair, as Mana's lexer counts them, so the file's own `</template>` is found where it is.

`language-configuration.json` gives `.mana` files HTML's comments, brackets and auto-closing quotes.
