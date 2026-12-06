// The Vite plugin (F5), at `@mana-js/compiler/vite` (and `@mana-js/mana/vite`): `plugins: [mana()]`. It runs
// in Node, at build time, so it isn't part of the package's root.
export type { ManaVitePlugin } from "#compiler";
export { mana } from "#internal/vite";
