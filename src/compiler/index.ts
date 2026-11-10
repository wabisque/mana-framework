import type {
  FileExtract,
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

// A `.mana` file, compiled (F1, F2): its path, and its blocks — the template, checked by parsing it where
// it is and shipped as its text (`template.source`); the script, if it has one; the styles. What a tool
// makes of them (a module, its CSS) comes with steps 2 and 3.
export interface CompiledFile extends FileExtract {
  file: string;
}
