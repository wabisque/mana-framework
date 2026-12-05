# Changelog

Every release of Mana — `@mana-js/mana` and the packages it's made of, released together at one
version — newest first, with what changed for the apps that use it. The format
follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and versions follow
[Semantic Versioning](https://semver.org/): while Mana is at 0.x, a new minor version (0.2.0) may
break things, and a patch (0.1.1) doesn't.

Changes go under **Unreleased** as they're made. A release moves them under its own version and date,
which the release workflow checks (see "Releasing" in the README).

## [Unreleased]

## [0.2.0] - 2026-12-05

### Added

- `renderToString(component, { props, components })`, a component as HTML text with no browser, for pages and mails made on a server: the same renderer, into a tree that's written out. Nothing is mounted: no `onMounted()`, no listeners, and `<Teleport>` renders in place.

## [0.1.0] - 2026-11-30

The first release.

### Added

- `<script setup>` in `.mana` files: the script is `setup()`'s body, and everything it declares or imports
  at its top level is the template's. `defineProps()`, `defineEmits()`, `defineExpose()` and
  `defineOptions()` declare what `defineComponent()`'s options would. A plain `<script>` can sit beside it,
  for what runs once and what the file exports. `mana-tsc` checks it, its mistakes placed where they are.
- `useAttrs()` and `useSlots()`, for what `setup()`'s second argument gives, in any `setup()`.
- A component used in a template is found among `setup()`'s bindings too (`<Picker>` for an imported
  `Picker`), after the component's own `components` and before the app-wide ones.
- A `.mana` file's module exports whatever else its script exports, beside the component.
- The compiler's `CompiledFile` has `setup`, `bindings` and `lang`, the script part's language.
- In `<script setup lang="ts">`, props and events by their types: `defineProps<{ … }>()`, with defaults in
  `withDefaults()`, and `defineEmits<{ save: [id: number] }>()`, whose `emit()` types each event's
  arguments. What a prop is checked against at runtime is worked out from its type.
- `defineModel<T>()` in `<script setup>`, and `useModel(props, name)` anywhere: a two-way prop's value,
  which can be written. `computed({ get, set })` makes a computed value that can be written
  (`WritableComputed`), which a template can assign.
- Events and injections by name: `bus.emit("saved", 7)`, `provide("theme", theme)`, `inject("theme")`,
  typed in TypeScript by the `ManaEvents` and `ManaInjections` an app extends. Keys still work.
- `useTemplateRef<HTMLInputElement>("field")`: a template ref typed by a type argument.
- `mana-tsc` checks templates: the names their expressions use, `m-for`'s aliases, `m-model`'s target, a
  component's tag, props and events, and elements' DOM events, against the component's types, in files with
  a TypeScript script and template-only ones. A tag nothing registers is an error; declare what an app
  registers with `app.component()` in `ManaComponents`.
- Types for template tooling: `TemplateContext`, `ComponentTemplateContext`, `ComponentInputProps`,
  `ComponentEventArgs`, `ElementEventOf` and `ManaComponents`.
- Mana as packages under `@mana-js`: `@mana-js/mana`, all an app needs, and the ones it's made of —
  `reactivity`, `parser`, `runtime`, `router`, `store`, `events`, `compiler` and `shared` — each usable
  on its own.
- Components defined with `defineComponent()`: props with types, defaults and type-guard checks, events,
  `m-model` on components, slots and scoped slots, attributes passed on to the root, lifecycle hooks,
  template refs, `provide()` and `inject()`, `<Component :is>`, `<KeepAlive>`, `<Teleport>`, and `:key`
  to start a component afresh.
- Templates with `{{ }}` and the `m-if`, `m-else-if`, `m-else`, `m-for`, `m-bind` (`:`), `m-on` (`@`),
  `m-model` and `m-slot` (`#`) directives, with Vue's event and key modifiers. Expressions are
  JavaScript, evaluated without `eval`, so they work under a strict Content-Security-Policy.
- Fine-grained reactivity: `ref()`, `reactive()`, `readonly()`, `computed()`, `effect()`, `watch()`,
  `batch()`, `untrack()`, scopes, and `resource()` for loading data.
- Single-file components: `.mana` files with scoped styles, compiled by the Vite plugin
  (`@mana-js/mana/vite`) or by `compile()` (`@mana-js/mana/compiler`), and type-checked by `mana-tsc`.
- A router with Laravel-style routes: `{id}` parameters, `where` constraints, names, guards and named
  middleware, nested layouts, lazy pages, pages kept alive, and leave guards.
- Stores (`defineStore()`) with subscriptions, action hooks and persistence, and a typed event bus.
- Development and production builds, chosen by the `production` export condition, and the console tools
  (`__MANA__`) while developing.
- Single files for pages without a bundler: `dist/mana.esm.js` and `dist/mana.global.js`, each with a
  production version.

### Changed

- Every package is MIT-licensed and public (was UNLICENSED, restricted), with a LICENSE file (M12).
- New apps start from mana-project's starter, laid over by `npm create mana@latest` (`create-mana`) with a kit — None, Auth or Organisations; the framework itself is unchanged (M13).
- `mana-tsc`'s `bin` is written `build/bin/mana-tsc.js`, without the `./` that npm strips when publishing, warning that it "removed" the bin (M12).

[Unreleased]: https://github.com/innova-ghx/mana-framework/compare/v0.2.0...HEAD
[0.2.0]: https://github.com/innova-ghx/mana-framework/compare/v0.1.0...v0.2.0
[0.1.0]: https://github.com/innova-ghx/mana-framework/tree/v0.1.0
