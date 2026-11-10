import type {
  CompiledFile,
  CompileOptions,
} from "#compiler";
import { CompileError } from "#compiler";
import { scopeStyle } from "#internal/style";
import { FileParser, ParseError } from "#parser";

// Compiles a `.mana` file (F1, F2, F3): reads its blocks and parses its template where it is, so a
// mistake in it fails the build at its file, line and column, as a CompileError. The template ships as
// its text, which the runtime parses as it parses any template (F2, revised 2026-11-10). When a style is
// scoped, the component gets its mark, and each scoped style is rewritten to reach only the elements
// carrying it, which the renderer marks (F3).
export function compile(source: string, options: CompileOptions): CompiledFile {
  try {
    const extract = FileParser.exec(source);
    const mark = extract.styles.some(style => style.scoped) ? fileMark(options.file) : null;

    return {
      file: options.file,
      mark,
      template: extract.template.source,
      script: extract.script,
      styles: extract.styles.map(style => mark != null && style.scoped
        ? scopeStyle(style.source, mark, style.start)
        : style.source),
      extract,
    };
  } catch(error) {
    // The style rewriter's mistakes are placed in the file here; the parser's already are.
    if(error instanceof ParseError)
      error.locate(source);

    if(error instanceof ParseError && error.line != null && error.column != null) {
      throw new CompileError(error.description, {
        file: options.file,
        line: error.line,
        column: error.column,
      });
    }

    throw error;
  }
}

// A component's mark for its scoped styles (F3): `data-m-` and a hash of its file's path, so it's the same
// on every build and every machine (a `\` read as `/`). FNV-1a, 32 bits, as eight hex digits.
export function fileMark(file: string) {
  const path = file.replaceAll("\\", "/");
  let hash = 0x811c9dc5;

  for(let index = 0; index < path.length; index++) {
    hash ^= path.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }

  return `data-m-${hash.toString(16).padStart(8, "0")}`;
}
