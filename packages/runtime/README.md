# @mana-js/runtime

Mana's runtime: applications, components, injection and lifecycle hooks, and the renderer that puts templates
on the page and keeps them up to date, with no virtual DOM.

It's one of the packages [Mana](../../README.md) is made of. An app installs
[`@mana-js/mana`](../mana/README.md), which includes it, and imports from there; this package is for a tool
that needs only this part.

## What it exports

`createApp()`, `defineComponent()`, `provide()`, `inject()` and `injectionKey()` (by key or by name,
typed by `ManaInjections`), `onMounted()`, `onUnmounted()`, `onActivated()` and `onDeactivated()`,
`useTemplateRef()`, `useAttrs()`, `useSlots()` and `useModel()`, component registries, and the renderer's
`Renderer`, `Evaluator` and entities.

What it exports at `./internal/…` is for Mana's other packages, isn't part of its API, and can change in any
release.

How to use it: [Components](../../docs/guide/04-components.md), in Mana's guide.
