# Mana

Mana is a framework for building web apps, written in TypeScript, in the spirit of Vue 3: HTML templates
with `{{ }}` and `m-` directives, components with `setup()`, and fine-grained reactivity with no virtual
DOM. This repository holds its packages, its guide and its tools.

**Using Mana?** Start with [`@mana-js/mana`](packages/mana/README.md), the package an app installs, and
[the guide](docs/guide/01-getting-started.md).

## The packages

Each is in `packages/`, published under `@mana-js`, and all of them are released together, at one
version.

| Package | What it holds | Depends on |
| --- | --- | --- |
| [`mana`](packages/mana) | All of Mana for an app: the packages below, the compiler at `./compiler`, the Vite plugin at `./vite`, `.mana` types at `./client`, `mana-tsc`, and the single files in `dist/` | all of them |
| [`runtime`](packages/runtime) | Applications, components, injection, lifecycle hooks and the renderer | shared, reactivity, parser |
| [`router`](packages/router) | The router | shared, reactivity, runtime |
| [`store`](packages/store) | Stores and their persistence | shared, reactivity, runtime |
| [`events`](packages/events) | The app's event bus | shared, reactivity, runtime |
| [`compiler`](packages/compiler) | `compile()` for `.mana` files, the Vite plugin and `mana-tsc` | shared, parser |
| [`parser`](packages/parser) | The parsers for templates, template expressions and `.mana` files | shared |
| [`reactivity`](packages/reactivity) | Refs, reactive objects, computed values, effects, watchers and resources | shared |
| [`shared`](packages/shared) | The helpers they share, and the development/production switch (`./mode`) | — |

`testing/` (`@mana-js/testing`) holds the helpers the suites share, and is never published.

## Working on Mana

```sh
npm install
npm test
```

`npm test` builds every package, then runs every package's suites with Node's test runner. To run one
package's: `npm test -w @mana-js/runtime` (after a build). `npm run build` only builds: each package's
TypeScript into its `build/` with `tsc -b`, in the order they depend on each other, then `dist/` for
`@mana-js/mana`. `npm run dev` rebuilds as files change.

- A package's `src/` has a folder per area (`core`, `renderer`, `router`…), its helpers in `internal/`,
  and what it exports in `utilities/`. Its files import each other by the package's own aliases
  (`#core`, `#internal/…`), and other packages by name — another's internals at `./internal/…`, which
  aren't public. `packages/mana/tests/boundaries.test.mjs` checks every import against each package's
  dependencies.
- `docs/roadmap.md`, `docs/decisions.md` and `docs/architecture.md` are for building Mana: what's planned,
  what was decided and why, and how the code fits together. `docs/guide/` is for using it.
- The VS Code extension that highlights `.mana` files is in a repository of its own, `mana-vscode`.

## Releasing

GitHub Actions (`.github/workflows/ci.yml`) builds and tests every push and pull request on Node 22, 24
and 26. Pushing a version tag also publishes every package at that version, once its tests have passed:

1. In [CHANGELOG.md](CHANGELOG.md), move what's under **Unreleased** under the new version, dated:
   `## [0.2.0] - 2026-12-01`. Commit it.
2. Run `npm run release -- 0.2.0`. It sets every package's version, and their dependencies on each other,
   to 0.2.0, links the changelog's entry, commits, and tags the commit `v0.2.0`. It stops, changing
   nothing, if the working tree isn't clean or the changelog has no dated entry for the version.
   `npm run release -- 0.2.0 --dry-run` says what it would do.
3. Push the branch with its tag: `git push --follow-tags`.

The release stops before publishing if a package's version isn't the tag's, or the changelog has no dated
entry for it, and every suite runs again first. Packages are published in the order they depend on each
other, and one already on npm at that version is skipped, so a release that stopped halfway can be run
again.

Publishing keeps no token: npm trusts the repository's workflow itself ("trusted publishing", OIDC), and signs
each version with its provenance. Once, from a terminal where you're logged in (`npm login`), run
`node scripts/trust.mjs --apply` (without `--apply` it only says what it would do; `--list` shows what's
trusted): it runs `npm trust github` for each package, asking for your two-factor code. It needs the packages'
`repository.url` to be the GitHub repository's (`wabisque/mana-framework`) and `ci.yml` to be the workflow.
A package that npm has never seen (a new one) can't be trusted yet: publish its first version by hand
(`node scripts/publish.mjs`), then run the script.

## Licence

Mana is MIT-licensed, and its packages are public on npm (see [LICENSE](LICENSE)).
