import type { FileScript } from "@mana-js/parser";
import { ParseError } from "@mana-js/parser";
import type { CompiledFile } from "#compiler";
import type { MacroCall, TopLevel } from "#internal/scan";
import { scanTopLevel } from "#internal/scan";

// A file's script as the module it becomes (F10), and where each part of it is in the file.
export interface ScriptModule {
  lang: FileScript["lang"];
  code: string;
  // Where in the file an offset in `code` came from.
  position(offset: number): number;
}

// How what's between the file's scripts is kept: as its line breaks only, for a bundler, which reports
// lines; or as spaces too, so an offset in the module is the file's wherever it can be, for mana-tsc.
export type ScriptLayout = "lines" | "offsets";

// What the compiler made of a `<script setup>` and the plain `<script>` beside it, if there is one.
export interface SetupAnalysis {
  setup: TopLevel;
  plain: TopLevel | null;
  // What the template can use: the plain script's values, then the setup's, each once.
  bindings: string[];
}

// Reads a file's `<script setup>` and the plain `<script>` beside it, failing on what they can't do.
export function analyseSetup(setup: FileScript, plain: FileScript | null): SetupAnalysis {
  const setupLevel = scanTopLevel(setup.source, { origin: setup.start, setup: true });
  const plainLevel = plain ? scanTopLevel(plain.source, { origin: plain.start, setup: false }) : null;

  if(plainLevel?.exportDefault != null && plain)
    throw new ParseError("A <script> beside <script setup> can't export default: the component is the setup's, and defineOptions() gives it options", plain.start + plainLevel.exportDefault);

  return {
    setup: setupLevel,
    plain: plainLevel,
    bindings: [...new Set([...plainLevel?.names ?? [], ...setupLevel.names])],
  };
}

// Builds a module from pieces, each either the file's own text, from where it was, or text of its own.
class ModuleBuilder {
  code = "";
  private readonly pieces: { generated: number; source: number | null; length: number }[] = [];

  copy(text: string, source: number) {
    this.pieces.push({ generated: this.code.length, source, length: text.length });
    this.code += text;
  }

  add(text: string) {
    this.pieces.push({ generated: this.code.length, source: null, length: text.length });
    this.code += text;
  }

  // An offset in the module as one in the file: in copied text, where it was copied from; in text of its
  // own, where the next copied text starts.
  position(offset: number) {
    for(const piece of this.pieces) {
      if(piece.source != null && offset < piece.generated + piece.length)
        return piece.source + Math.max(0, offset - piece.generated);
    }

    return this.pieces.findLast(piece => piece.source != null)?.source ?? 0;
  }
}

// The script part of a compiled file, as its module: a plain script as it is, after the file's text
// before it, blanked; a `<script setup>` turned into a component (setupModule()). Null with no script.
export function scriptModule(compiled: CompiledFile, layout: ScriptLayout): ScriptModule | null {
  const { setup, script } = compiled;
  const source = compiled.extract.source;
  const blank = (text: string) => layout == "lines" ? text.replace(/[^\r\n]/g, "") : text.replace(/[^\r\n]/g, " ");
  const builder = new ModuleBuilder();

  if(!setup) {
    if(!script)
      return null;

    builder.copy(blank(source.slice(0, script.start)), 0);
    builder.copy(script.source, script.start);

    return {
      lang: script.lang,
      code: builder.code,
      position: offset => builder.position(offset),
    };
  }

  setupModule(builder, compiled, setup, analyseSetup(setup, script), blank);

  return {
    lang: setup.lang,
    code: builder.code,
    position: offset => builder.position(offset),
  };
}

// A `<script setup>` as a component (F10). Its body becomes `__manaSetup()`, in place, line for line: its
// imports leave for the module's top level, and its macros become what they stand for — defineProps()
// the props, defineEmits() the context's emit(), defineExpose() its expose(), defineOptions() nothing —
// and it returns every value the template can use. After it, the module defines the component from
// what the macros declare, whose setup() is `__manaSetup()`, typed by them. A plain `<script>` stays as
// it is, at the module's top level, where it is in the file.
function setupModule(builder: ModuleBuilder, compiled: CompiledFile, setup: FileScript, analysis: SetupAnalysis, blank: (text: string) => string) {
  const source = compiled.extract.source;
  const { script } = compiled;
  const typed = setup.lang == "ts";
  const blocks = [setup, ...script ? [script] : []].sort((a, b) => a.start - b.start);
  const macros = analysis.setup.macros;
  let at = 0;

  for(const block of blocks) {
    builder.copy(blank(source.slice(at, block.start)), at);

    if(block == setup) {
      builder.add(typed
        ? "function __manaSetup(__manaProps: Parameters<__ManaSetup>[0], __manaContext: Parameters<__ManaSetup>[1]): ReturnType<__ManaSetup> {"
        : "function __manaSetup(__manaProps, __manaContext) {");
      setupBody(builder, setup, analysis.setup, blank);
      builder.add(` return { ${analysis.bindings.join(", ")} }; }`);
    } else {
      builder.copy(block.source, block.start);
    }

    at = block.end;
  }

  builder.add("\n");

  for(const span of analysis.setup.imports) {
    builder.copy(setup.source.slice(span.start, span.end), setup.start + span.start);
    builder.add("\n");
  }

  const argument = (call: MacroCall | undefined) => call && setup.source.slice(call.argument.start, call.argument.end).trim() ? call : null;
  const options = argument(macros.get("defineOptions"));
  const props = argument(macros.get("defineProps"));
  const emits = argument(macros.get("defineEmits"));
  const copyArgument = (call: MacroCall) => builder.copy(setup.source.slice(call.argument.start, call.argument.end), setup.start + call.argument.start);

  builder.add(`import { defineComponent as __manaDefineComponent } from "@mana-js/mana";\n`);
  builder.add("const __manaDefinition = __manaDefineComponent({\n");

  if(options) {
    builder.add("  ...(");
    copyArgument(options);
    builder.add("),\n");
  }

  if(props) {
    builder.add("  props: ");
    copyArgument(props);
    builder.add(",\n");
  }

  if(emits) {
    builder.add("  emits: ");
    copyArgument(emits);
    builder.add(",\n");
  }

  builder.add("});\n");

  if(typed)
    builder.add("type __ManaSetup = NonNullable<typeof __manaDefinition.setup>;\n");

  builder.add("export default __manaDefineComponent({ ...__manaDefinition, setup: __manaSetup });\n");
}

// The `<script setup>`'s own text, with its imports blanked and its macros replaced.
function setupBody(builder: ModuleBuilder, setup: FileScript, level: TopLevel, blank: (text: string) => string) {
  const edits: BodyEdit[] = [
    ...level.imports.map(span => ({ ...span, text: "", keep: null })),
    ...[...level.macros.values()].map(call => macroEdit(call)),
  ].sort((a, b) => a.start - b.start);
  let at = 0;

  for(const edit of edits) {
    builder.copy(setup.source.slice(at, edit.start), setup.start + at);
    builder.add(edit.text);

    if(edit.keep != null)
      builder.copy(setup.source.slice(edit.start + edit.keep, edit.end), setup.start + edit.start + edit.keep);
    else
      builder.copy(blank(setup.source.slice(edit.start, edit.end)), setup.start + edit.start);

    at = edit.end;
  }

  builder.copy(setup.source.slice(at), setup.start + at);
}

// A change to the setup's text: what replaces the span, and from how far into it the span's own text is kept
// after that (defineExpose's arguments, after its name), or null to blank the rest.
interface BodyEdit {
  start: number;
  end: number;
  text: string;
  keep: number | null;
}

// What a macro's call becomes.
function macroEdit(call: MacroCall): BodyEdit {
  switch(call.name) {
    case "defineProps":
      return { start: call.start, end: call.end, text: "__manaProps", keep: null };
    case "defineEmits":
      return { start: call.start, end: call.end, text: "__manaContext.emit", keep: null };
    case "defineExpose":
      return { start: call.start, end: call.end, text: "__manaContext.expose", keep: call.name.length };
    case "defineOptions":
      return { start: call.start, end: call.end, text: "void 0", keep: null };
  }
}
