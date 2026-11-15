# @mana-js/router

Mana's router: Laravel-style routes with `{id}` parameters, `where` constraints, names, guards and middleware,
nested layouts, lazy pages and pages kept alive, on the History API.

It's one of the packages [Mana](../../README.md) is made of. An app installs
[`@mana-js/mana`](../mana/README.md), which includes it, and imports from there; this package is for a tool
that needs only this part.

## What it exports

`createRouter()`, `useRouter()`, `useRoute()`, `onBeforeRouteLeave()`, `onBeforeRouteUpdate()`, and the
`RouterLink` and `RouterView` components.

What it exports at `./internal/…` is for Mana's other packages, isn't part of its API, and can change in any
release.

How to use it: [The router](../../docs/guide/06-router.md), in Mana's guide.
