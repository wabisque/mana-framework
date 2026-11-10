import type {
  FileExtract,
  FileScript,
  SourcePoint,
} from "#parser";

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
  // The script, as written, if the file has one.
  script: FileScript | null;
  // Each style's CSS, in order: a scoped one rewritten to reach only the component's elements (F3).
  styles: string[];
  // The file as read: each block, and where it is.
  extract: FileExtract;
}
