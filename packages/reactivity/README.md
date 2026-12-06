# @mana-js/reactivity

Mana's reactivity: refs, reactive objects, computed values, effects, watchers and resources, and the signals
and scopes underneath them. Nothing in it knows about the DOM.

It's one of the packages [Mana](../../README.md) is made of. An app installs
[`@mana-js/mana`](../mana/README.md), which includes it, and imports from there; this package is for a tool
that needs only this part.

## What it exports

`ref()`, `reactive()`, `readonly()`, `computed()`, `effect()`, `watch()` and `onWatcherCleanup()`, `batch()`,
`untrack()`, `resource()`, and the `Signal`, `Computed`, `WritableComputed`, `Effect`, `Scope`, `Ref` and
`Resource` classes.

What it exports at `./internal/…` is for Mana's other packages, isn't part of its API, and can change in any
release.

How to use it: [Reactivity](../../docs/guide/03-reactivity.md), in Mana's guide.
