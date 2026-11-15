# @mana-js/shared

The small helpers every Mana package uses, and the switch between Mana's development and production builds.

It's one of the packages [Mana](../../README.md) is made of. An app installs
[`@mana-js/mana`](../mana/README.md), which includes it, and imports from there; this package is for a tool
that needs only this part.

## What it exports

`setOf()` and `isMember()`, `unreachable()`, `regexGroup()` and `escapeRegExp()`; at `./mode`, `DEVELOPMENT`,
which is `false` under the `production` export condition (as Vite's `vite build` asks for) and `true`
otherwise.

What it exports at `./internal/…` is for Mana's other packages, isn't part of its API, and can change in any
release.
