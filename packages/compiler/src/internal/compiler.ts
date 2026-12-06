import { FileParser, ParseError } from "@mana-js/parser";
import { lineAndColumn } from "@mana-js/parser/internal/source";
import type {
  CompiledFile,
  CompileOptions,
  FilePart,
} from "#compiler";
import { CompileError } from "#compiler";
import { analyseSetup, scriptModule } from "#internal/setup";
import { scopeStyle } from "#internal/style";

// Compiles a `.mana` file (F1, F2, F3): reads its blocks and parses its template where it is, so a
// mistake in it fails the build at its file, line and column, as a CompileError. The template ships as
// its text, which the runtime parses as it parses any template (F2, revised 2026-11-10). When a style is
// scoped, the component gets its mark, and each scoped style is rewritten to reach only the elements
// carrying it, which the renderer marks (F3). A `<script setup>` is read for what its template can use, and
// checked, so a mistake in it fails the build too (F10).
export function compile(source: string, options: CompileOptions): CompiledFile {
  try {
    const extract = FileParser.exec(source);
    const mark = extract.styles.some(style => style.scoped) ? fileMark(options.file) : null;
    const analysis = extract.setup ? analyseSetup(extract.setup, extract.script) : null;

    return {
      file: options.file,
      mark,
      template: extract.template.source,
      script: extract.script,
      setup: extract.setup,
      lang: (extract.setup ?? extract.script)?.lang ?? null,
      bindings: analysis?.bindings ?? null,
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

// The module a `.mana` file becomes (F5, F9): its script's definition, with its template and mark, and
// whatever else its script exports (F10). The script and each style are modules of their own, named by a
// query on the file (filePart()), imported by its name, so Vite and Node find them beside it alike.
export function componentModule(compiled: CompiledFile) {
  const name = compiled.file.replaceAll("\\", "/").split("/").at(-1) ?? compiled.file;
  const script = compiled.lang ? `./${name}?mana&type=script&lang.${compiled.lang}` : null;
  const imports = [
    ...script ? [`import definition from ${JSON.stringify(script)};`, `export * from ${JSON.stringify(script)};`] : [],
    ...compiled.styles.map((_, index) => `import ${JSON.stringify(`./${name}?mana&type=style&index=${index}&lang.css`)};`),
  ];
  const lines = [
    ...imports,
    ...imports.length ? [""] : [],
    "export default {",
    ...script ? ["  ...definition,"] : [],
    `  template: ${JSON.stringify(compiled.template)},`,
    ...compiled.mark ? [`  mark: ${JSON.stringify(compiled.mark)},`] : [],
    "};",
    "",
  ];

  return lines.join("\n");
}

// Which part of a `.mana` file a module's query names, or null for the file itself.
export function filePart(query: string): FilePart | null {
  const parameters = new URLSearchParams(query);

  if(!parameters.has("mana"))
    return null;

  if(parameters.get("type") == "script")
    return { type: "script" };

  const index = Number(parameters.get("index"));

  return parameters.get("type") == "style" && Number.isInteger(index) && index >= 0
    ? { type: "style", index }
    : null;
}

// A part's text, as its module: blank lines first, so its lines are the file's, and a mistake in it is
// reported on the line it's on in the file. The script's is its module (scriptModule()): a plain script as
// it is, a `<script setup>` as the component it becomes. Null if the file hasn't that part.
export function partSource(compiled: CompiledFile, part: FilePart) {
  if(part.type == "script")
    return scriptModule(compiled, "lines")?.code ?? null;

  const block = compiled.extract.styles[part.index];
  const text = compiled.styles[part.index];

  if(!block || text == null)
    return null;

  return "\n".repeat(lineAndColumn(compiled.extract.source, block.start).line - 1) + text;
}
