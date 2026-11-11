// What the package exposes for compiling `.mana` files (F1, F5), at `@ighx/mana/compiler`. It runs at
// build time, in Node, so it isn't part of the package's root, which a browser loads; nor is it in
// `#utilities`.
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
