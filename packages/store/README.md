# @mana-js/store

Mana's stores: shared state defined with `setup()`'s style, with subscriptions, action hooks and persistence.

It's one of the packages [Mana](../../README.md) is made of. An app installs
[`@mana-js/mana`](../mana/README.md), which includes it, and imports from there; this package is for a tool
that needs only this part.

## What it exports

`createStores()`, the plugin an app installs, and `defineStore()`.

What it exports at `./internal/…` is for Mana's other packages, isn't part of its API, and can change in any
release.

How to use it: [Stores](../../docs/guide/07-stores.md), in Mana's guide.
