import type { CompilePoint } from "#compiler";

// A mistake in a `.mana` file, where it is in the file (F2): its message reads
// `src/views/Invoice.mana:42:7: Expected </div> but found </span>.`, as compilers write them, and its
// file, line and column are there for a tool to point at (Vite's overlay does, F5).
export default class CompileError extends Error {
  readonly description;
  readonly file;
  readonly line;
  readonly column;

  constructor(description: string, point: CompilePoint) {
    super(`${point.file}:${point.line}:${point.column}: ${description}.`);

    this.name = "CompileError";
    this.description = description;
    this.file = point.file;
    this.line = point.line;
    this.column = point.column;
  }
}
