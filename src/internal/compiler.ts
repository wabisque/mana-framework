import type {
  CompiledFile,
  CompileOptions,
} from "#compiler";
import { CompileError } from "#compiler";
import { FileParser, ParseError } from "#parser";

// Compiles a `.mana` file (F1, F2): reads its blocks and parses its template where it is, so a mistake
// in it fails the build at its file, line and column, as a CompileError. The template ships as its text,
// which the runtime parses as it parses any template (F2, revised 2026-11-10).
export function compile(source: string, options: CompileOptions): CompiledFile {
  try {
    return {
      ...FileParser.exec(source),
      file: options.file,
    };
  } catch(error) {
    if(error instanceof ParseError && error.line != null && error.column != null)
      throw new CompileError(error.description, {
        file: options.file,
        line: error.line,
        column: error.column,
      });

    throw error;
  }
}
