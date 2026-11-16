# @mana-js/events

Mana's app-wide event bus: names or keys that type their payloads, and listeners that go with the component
or store that added them.

It's one of the packages [Mana](../../README.md) is made of. An app installs
[`@mana-js/mana`](../mana/README.md), which includes it, and imports from there; this package is for a tool
that needs only this part.

## What it exports

`createEvents()`, the plugin an app installs, `eventKey()` and `useEvents()`. An event is a key or a name,
typed by `ManaEvents`, which an app extends.

What it exports at `./internal/…` is for Mana's other packages, isn't part of its API, and can change in any
release.

How to use it: [App events](../../docs/guide/08-events.md), in Mana's guide.
