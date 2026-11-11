// What the package exposes for Vite (F5), at `@ighx/mana/vite`: `plugins: [mana()]`. It runs in Node, at
// build time, so it isn't part of the package's root, nor of `#utilities`.
export type { ManaVitePlugin } from "#compiler";
export { mana } from "#internal/vite";
