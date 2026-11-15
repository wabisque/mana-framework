# @mana-js/compiler

Mana's compiler for `.mana` files, which runs at build time, in Node: it reads a file's template, script and
styles, scopes its styles, and reports mistakes at `file:line:col`. With it are the Vite plugin, at
`@mana-js/compiler/vite`, and `mana-tsc`, which type-checks a project with its `.mana` files on TypeScript 7's
API.

It's one of the packages [Mana](../../README.md) is made of. An app installs
[`@mana-js/mana`](../mana/README.md), which includes it, and imports from there; this package is for a tool
that needs only this part.

## What it exports

`compile()`, `CompileError`, `componentModule()`, `filePart()` and `partSource()`; `mana()` at `./vite`; the
`mana-tsc` command.

What it exports at `./internal/…` is for Mana's other packages, isn't part of its API, and can change in any
release.

How to use it: [Single-file components](../../docs/guide/05-single-file-components.md), in Mana's guide.
