// What the package exposes for compiling `.mana` files (F1, F5), at `@mana-js/compiler` (and
// `@mana-js/mana/compiler`). It runs at build time, in Node, so it isn't part of `@mana-js/mana`'s root,
// which a browser loads.
export type {
  CompiledFile,
  CompileOptions,
  CompilePoint,
  FilePart,
} from "#compiler";
export { CompileError } from "#compiler";
export {
  compile,
  componentModule,
  filePart,
  partSource,
} from "#internal/compiler";
