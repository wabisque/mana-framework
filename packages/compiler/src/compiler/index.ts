import type { FileExtract, FileScript, SourcePoint } from "@mana-js/parser";

export { default as CompileError } from "#compiler/CompileError";

// What compile() is told about the file: its path, as a tool names it, for messages.
export interface CompileOptions {
  file: string;
}

// A place in a file: its path, line and column.
export interface CompilePoint extends SourcePoint {
  file: string;
}

// A `.mana` file, compiled: what each of its blocks ships as, and the file as it was read.
export interface CompiledFile {
  file: string;
  // The attribute marking the component's elements (F3) — `data-m-` and a hash of its path — when one of
  // its styles is scoped; null otherwise. Its definition carries it as `mark`.
  mark: string | null;
  // The template's text, checked where it is in the file and shipped as it's written (F2).
  template: string;
  // The plain `<script>`, as written, if the file has one.
  script: FileScript | null;
  // The `<script setup>`, as written, if the file has one (F10).
  setup: FileScript | null;
  // The language of the script part (partSource()), which both scripts share: null without a script.
  lang: FileScript["lang"] | null;
  // With a `<script setup>`, what its template can use: the names both scripts declare and import at their
  // top level, values only. Null without one, when it's what setup() returns.
  bindings: readonly string[] | null;
  // Each style's CSS, in order: a scoped one rewritten to reach only the component's elements (F3).
  styles: string[];
  // The file as read: each block, and where it is.
  extract: FileExtract;
}

// A part of a `.mana` file served as a module of its own (F5, F9), named by its query: its script
// (`Card.mana?mana&type=script&lang.ts`) or one of its styles (`Card.mana?mana&type=style&index=0&lang.css`).
export type FilePart = { type: "script" } | { type: "style"; index: number };

// The Vite plugin (F5), as a plain object Vite takes as its own: Mana doesn't depend on Vite.
export interface ManaVitePlugin {
  name: string;
  enforce: "pre";
  configResolved(config: { root: string }): void;
  transform(code: string, id: string): string | null;
  handleHotUpdate<TModule extends { id: string | null }>(context: ManaHotUpdate<TModule>): Promise<TModule[] | undefined>;
}

// What Vite tells the plugin when a file is saved: which, its new text, and the modules made from it.
export interface ManaHotUpdate<TModule extends { id: string | null }> {
  file: string;
  modules: TModule[];
  read(): string | Promise<string>;
}

// What `mana-tsc` checks (F4): the project whose tsconfig.json this is.
export interface TypeCheckOptions {
  project: string;
}

// A problem `mana-tsc` found, where it is: a `.mana` script's in its `.mana` file, at the line and column
// it's on there. `code` is TypeScript's (`TS2322`), or `MANA` for a mistake in a file's template or blocks.
export interface TypeCheckProblem {
  file: string | null;
  line: number | null;
  column: number | null;
  code: string;
  category: "error" | "warning" | "suggestion" | "message";
  text: string;
}
