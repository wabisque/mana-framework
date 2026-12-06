import type { FileScript } from "@mana-js/parser";
import { ParseError } from "@mana-js/parser";
import type { CompiledFile } from "#compiler";
import ModuleBuilder from "#compiler/ModuleBuilder";
import type { MacroCall, ScanSpan, TopLevel } from "#internal/scan";
import { scanTopLevel, tokenize } from "#internal/scan";
import { templateChecks, templateHelpers } from "#internal/template-check";
import type { PropOfType, ScopedType, TypeScope, TypeText } from "#internal/types";
import { eventsOfType, propsOfType, runtimeTypes, typeTokens } from "#internal/types";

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

// What a `<script setup>`'s props are: none, declared in defineProps()'s argument, or by its type (F13),
// with withDefaults()'s defaults.
export type PropsPlan =
  | { kind: "none" }
  | { kind: "runtime"; call: MacroCall }
  | { kind: "type"; call: MacroCall; type: ScanSpan; props: PropOfType[]; defaults: DefaultsPlan | null };

export interface DefaultsPlan {
  // The whole withDefaults() call, which the props replace.
  call: MacroCall;
  // Its second argument, `{ count: 1 }`, and the props it gives defaults to.
  value: ScanSpan;
  keys: string[];
}

// Its events: none, listed in defineEmits()'s argument, or by its type, whose names are read from it.
export type EmitsPlan =
  | { kind: "none" }
  | { kind: "runtime"; call: MacroCall }
  | { kind: "type"; call: MacroCall; type: ScanSpan; names: string[] };

// A defineModel() (F14): the model prop's name, its type argument and options, and what its value is
// checked against.
export interface ModelPlan {
  call: MacroCall;
  name: string;
  type: ScanSpan | null;
  options: ScanSpan | null;
  types: string[] | null;
  // Whether it's always set — its options say `required` or give a `default`, or it's a Boolean, false
  // when it isn't passed — so it's typed without undefined.
  set: boolean;
}

// What the compiler made of a `<script setup>` and the plain `<script>` beside it, if there is one.
export interface SetupAnalysis {
  setup: TopLevel;
  plain: TopLevel | null;
  // What the template can use: the plain script's values, then the setup's, each once.
  bindings: string[];
  props: PropsPlan;
  emits: EmitsPlan;
  models: ModelPlan[];
}

// Reads a file's `<script setup>` and the plain `<script>` beside it, failing on what they can't do.
export function analyseSetup(setup: FileScript, plain: FileScript | null): SetupAnalysis {
  const setupLevel = scanTopLevel(setup.source, { origin: setup.start, setup: true });
  const plainLevel = plain ? scanTopLevel(plain.source, { origin: plain.start, setup: false }) : null;
  const fail = (description: string, at: number): never => {
    throw new ParseError(description, setup.start + at);
  };

  if(plainLevel?.exportDefault != null && plain)
    throw new ParseError("A <script> beside <script setup> can't export default: the component is the setup's, and defineOptions() gives it options", plain.start + plainLevel.exportDefault);

  const macros = setupLevel.macros;
  const typed = [...macros.values(), ...setupLevel.models].find(call => call.typeArgument);

  if(typed?.typeArgument && setup.lang != "ts")
    fail(`${typed.name}<…>() takes a type, which needs <script setup lang="ts">`, typed.typeArgument.start);

  // The types the file declares, for reading the macros' types: the plain script's, then the setup's.
  const scope = new Map<string, ScopedType>();

  const declare = (level: TopLevel | null, script: FileScript | null, module: boolean) => {
    for(const declaration of level?.types.values() ?? []) {
      if(script)
        scope.set(declaration.name, { declaration, source: script.source, origin: script.start, module });
    }
  };

  declare(plainLevel, plain, true);
  declare(setupLevel, setup, false);

  const text = (span: ScanSpan) => ({ text: setup.source.slice(span.start, span.end), origin: setup.start + span.start });
  const empty = (call: MacroCall) => !setup.source.slice(call.argument.start, call.argument.end).trim();

  return {
    setup: setupLevel,
    plain: plainLevel,
    bindings: [...new Set([...plainLevel?.names ?? [], ...setupLevel.names])],
    props: propsPlan(macros.get("defineProps"), macros.get("withDefaults"), scope, text, empty, fail),
    emits: emitsPlan(macros.get("defineEmits"), scope, text, empty, fail),
    models: modelPlans(setupLevel.models, setup.source, scope, text, fail),
  };
}

type Fail = (description: string, at: number) => never;
type TextOf = (span: ScanSpan) => TypeText;

function propsPlan(call: MacroCall | undefined, defaults: MacroCall | undefined, scope: TypeScope, text: TextOf, empty: (call: MacroCall) => boolean, fail: Fail): PropsPlan {
  if(defaults && (!call?.typeArgument || call.start != defaults.arguments[0]?.start || call.end != defaults.arguments[0]?.end))
    fail("withDefaults() takes defineProps<…>()'s call, with the props' type, and the defaults: withDefaults(defineProps<{ … }>(), { … })", defaults.start);

  if(!call)
    return { kind: "none" };

  if(!call.typeArgument)
    return { kind: "runtime", call };

  if(!empty(call))
    fail("defineProps() takes the props' type or their declaration, not both", call.argument.start);

  const props = propsOfType(text(call.typeArgument), scope);
  const value = defaults?.arguments[1];
  let plan: DefaultsPlan | null = null;

  if(defaults) {
    if(!value || defaults.arguments.length != 2)
      return fail("withDefaults() takes the defaults as its second argument: withDefaults(defineProps<{ … }>(), { count: 1 })", defaults.start);

    const keys = objectKeys(text(value), fail);
    const stray = keys.find(key => !props.some(prop => prop.name == key));

    if(stray)
      fail(`withDefaults() gives "${stray}" a default, but it isn't a prop`, value.start);

    plan = { call: defaults, value, keys };
  }

  return { kind: "type", call, type: call.typeArgument, props, defaults: plan };
}

function emitsPlan(call: MacroCall | undefined, scope: TypeScope, text: TextOf, empty: (call: MacroCall) => boolean, fail: Fail): EmitsPlan {
  if(!call)
    return { kind: "none" };

  if(!call.typeArgument)
    return { kind: "runtime", call };

  if(!empty(call))
    fail("defineEmits() takes the events' type or their names, not both", call.argument.start);

  return { kind: "type", call, type: call.typeArgument, names: eventsOfType(text(call.typeArgument), scope) };
}

function modelPlans(calls: readonly MacroCall[], source: string, scope: TypeScope, text: TextOf, fail: Fail): ModelPlan[] {
  const names = new Set<string>();

  return calls.map(call => {
    const [first, second] = call.arguments;
    const quoted = first && /^(["'])[^"'\\]*\1$/.test(source.slice(first.start, first.end)) ? first : null;
    const options = quoted ? second ?? null : first ?? null;
    const name = quoted ? source.slice(quoted.start + 1, quoted.end - 1) : "modelValue";

    if(first && !quoted && second)
      fail("defineModel() takes the model's name as a string, then its options", first.start);

    if(names.has(name))
      fail(`defineModel() declares "${name}" twice`, call.start);

    names.add(name);

    const type = call.typeArgument ? text(call.typeArgument) : null;
    const optionKeys = options && source.slice(options.start, options.end).trim().startsWith("{") ? objectKeys(text(options), fail) : [];
    const types = type ? runtimeTypes(typeTokens(type.text, type.origin), scope) : null;

    return {
      call,
      name,
      type: call.typeArgument,
      options,
      types,
      set: optionKeys.includes("required") || optionKeys.includes("default") || (types?.includes("Boolean") ?? false),
    };
  });
}

// An object literal's keys, as `withDefaults()` gives them: `{ count: 1, "label": "", items: () => [] }`.
function objectKeys(object: TypeText, fail: Fail): string[] {
  const tokens = tokenize(object.text, object.origin);
  const keys: string[] = [];
  let depth = 0;
  let expectKey = true;

  if(tokens[0]?.text != "{" || tokens.at(-1)?.text != "}")
    fail("Expected an object, { … }", object.origin);

  for(const token of tokens.slice(1, -1)) {
    if(depth == 0 && expectKey && ["name", "string", "number"].includes(token.kind)) {
      keys.push(token.kind == "string" ? token.text.slice(1, -1) : token.text);
      expectKey = false;
    }

    if(["(", "[", "{"].includes(token.text))
      depth++;
    else if([")", "]", "}"].includes(token.text))
      depth--;
    else if(depth == 0 && token.text == ",")
      expectKey = true;
  }

  return keys;
}

// The script part of a compiled file, as its module: a plain script as it is, after the file's text
// before it, blanked; a `<script setup>` turned into a component (setupModule()). Null with no script.
export function scriptModule(compiled: CompiledFile, layout: ScriptLayout): ScriptModule | null {
  const { setup, script } = compiled;
  const source = compiled.extract.source;
  const blank = (text: string) => layout == "lines" ? text.replace(/[^\r\n]/g, "") : text.replace(/[^\r\n]/g, " ");
  const builder = new ModuleBuilder();
  // What mana-tsc reads checks the template too (F17); what a bundler serves doesn't need to.
  const checks = layout == "offsets";

  if(!setup) {
    if(!script) {
      if(!checks)
        return null;

      templateOnlyModule(builder, compiled);

      return {
        lang: "ts",
        code: builder.code,
        position: offset => builder.position(offset),
      };
    }

    builder.copy(blank(source.slice(0, script.start)), 0);

    if(checks && script.lang == "ts")
      plainModule(builder, compiled, script);
    else
      builder.copy(script.source, script.start);

    return {
      lang: script.lang,
      code: builder.code,
      position: offset => builder.position(offset),
    };
  }

  setupModule(builder, compiled, setup, analyseSetup(setup, script), blank, checks && setup.lang == "ts");

  return {
    lang: setup.lang,
    code: builder.code,
    position: offset => builder.position(offset),
  };
}

// A `<script setup>` as a component (F10, F13, F14). Its body becomes `__manaSetup()`, in place, line for
// line: its imports, and its types and interfaces, leave for the module's top level; its macros become
// what they stand for — defineProps() (or withDefaults()) the props, defineEmits() the context's emit(),
// defineModel() a model's value (useModel()), defineExpose() the context's expose(), defineOptions()
// nothing — and it returns every value the template can use. After it, the module defines the component
// from what the macros declare, written or read from their types, and gives it `__manaSetup()` as its
// setup(), typed by them. A plain `<script>` stays as it is, at the module's top level, where it is.
function setupModule(builder: ModuleBuilder, compiled: CompiledFile, setup: FileScript, analysis: SetupAnalysis, blank: (text: string) => string, checks: boolean) {
  const source = compiled.extract.source;
  const { script } = compiled;
  const typed = setup.lang == "ts";
  const blocks = [setup, ...script ? [script] : []].sort((a, b) => a.start - b.start);
  const macros = analysis.setup.macros;
  const copy = (span: ScanSpan) => builder.copy(setup.source.slice(span.start, span.end), setup.start + span.start);
  let at = 0;

  for(const block of blocks) {
    builder.copy(blank(source.slice(at, block.start)), at);

    if(block == setup) {
      builder.add(typed
        ? "function __manaSetup(__manaProps: __ManaProps, __manaContext: Parameters<__ManaSetup>[1]): ReturnType<__ManaSetup> {"
        : "function __manaSetup(__manaProps, __manaContext) {");
      setupBody(builder, setup, analysis, blank);

      // The template, checked where every binding is in scope, with its type (F17).
      if(checks) {
        builder.add(`\nconst __manaTemplateContext = __manaContextOf({ ${analysis.bindings.join(", ")} }, __manaProps, __manaContext);\nfunction __manaTemplate(__ctx: typeof __manaTemplateContext) {\n`);
        templateChecks({
          builder,
          source,
          nodes: compiled.extract.template.nodes,
          known: knownNames(analysis, setup),
          components: new Set(analysis.bindings.filter(name => /^[A-Z]/.test(name))),
        });
        builder.add("}\nvoid __manaTemplate;\n");
      }

      builder.add(` return { ${analysis.bindings.join(", ")} }; }`);
    } else {
      builder.copy(block.source, block.start);
    }

    at = block.end;
  }

  builder.add("\n");

  for(const span of analysis.setup.imports) {
    copy(span);
    builder.add("\n");
  }

  if(typed) {
    for(const declaration of analysis.setup.types.values()) {
      if(declaration.kind == "alias" || declaration.kind == "interface") {
        copy(declaration.span);
        builder.add("\n");
      }
    }
  }

  const { props, emits, models } = analysis;
  const options = macros.get("defineOptions");

  builder.add(`import { defineComponent as __manaDefineComponent${models.length ? ", useModel as __manaUseModel" : ""} } from "@mana-js/mana";\n`);

  // The props' type, once, for what's typed by it.
  if(typed && props.kind == "type") {
    builder.add("type __ManaDeclared = ");
    copy(props.type);
    builder.add(";\n");
  }

  if(props.kind == "type" && props.defaults) {
    builder.add("const __manaDefaults = (");
    copy(props.defaults.value);
    builder.add(") satisfies { readonly [TKey in keyof __ManaDeclared]?: __ManaDeclared[TKey] | (() => __ManaDeclared[TKey]) };\n");
  }

  builder.add("const __manaDefinition = __manaDefineComponent({\n");

  if(options && options.argument.end > options.argument.start) {
    builder.add("  ...(");
    copy(options.argument);
    builder.add("),\n");
  }

  if(props.kind != "none" || models.length) {
    builder.add("  props: {\n");

    if(props.kind == "runtime") {
      builder.add("    ...(");
      copy(props.call.argument);
      builder.add("),\n");
    } else if(props.kind == "type") {
      for(const prop of props.props) {
        const defaulted = props.defaults?.keys.includes(prop.name) ?? false;
        const fields = [
          ...prop.types ? [`type: ${constructors(prop.types)}`] : [],
          ...!prop.optional && !defaulted ? ["required: true"] : [],
          ...defaulted ? [`default: __manaDefaults[${JSON.stringify(prop.name)}]`] : [],
        ];

        builder.add(`    ${JSON.stringify(prop.name)}: { ${fields.join(", ")} },\n`);
      }
    }

    for(const model of models) {
      builder.add(`    ${JSON.stringify(model.name)}: { model: true${model.types ? `, type: ${constructors(model.types)}` : ""}`);

      if(model.options) {
        builder.add(", ...(");
        copy(model.options);
        builder.add(")");
      }

      builder.add(" },\n");
    }

    builder.add("  },\n");
  }

  if(emits.kind == "runtime") {
    builder.add("  emits: ");
    copy(emits.call.argument);
    builder.add(",\n");
  } else if(emits.kind == "type") {
    builder.add(`  emits: [${emits.names.map(name => JSON.stringify(name)).join(", ")}],\n`);
  }

  builder.add("});\n");

  if(typed) {
    builder.add("type __ManaSetup = NonNullable<typeof __manaDefinition.setup>;\n");
    builder.add("type __ManaProps = ");

    if(props.kind == "type") {
      // Always set: what has a default, and a Boolean, which is false when it isn't passed.
      const set = props.props.filter(prop => props.defaults?.keys.includes(prop.name) || prop.types?.includes("Boolean"));
      const keys = set.map(prop => JSON.stringify(prop.name)).join(" | ");

      builder.add(keys ? `Readonly<Omit<__ManaDeclared, ${keys}> & Required<Pick<__ManaDeclared, ${keys}>>>` : "Readonly<__ManaDeclared>");
    } else {
      builder.add("Parameters<__ManaSetup>[0]");
    }

    for(const model of models) {
      if(model.type) {
        builder.add(` & { ${JSON.stringify(model.name)}: `);
        copy(model.type);
        builder.add(model.set ? " }" : " | undefined }");
      }
    }

    builder.add(";\n");

    if(emits.kind == "type") {
      builder.add("type __ManaEmit<TEvents> = TEvents extends (...args: never[]) => unknown ? TEvents : <TName extends keyof TEvents & string>(event: TName, ...args: TEvents[TName] extends readonly unknown[] ? TEvents[TName] : never) => void;\n");
      builder.add("function __manaEmit(context: Parameters<__ManaSetup>[1]): __ManaEmit<");
      copy(emits.type);
      builder.add("> { return context.emit; }\n");
    }
  }

  if(checks) {
    const components = options && objectKeys(textOf(setup, options.argument), unreadable).includes("components") ? "NonNullable<(typeof __manaDefinition)[\"components\"]>" : "{}";

    builder.add(templateHelpers(components));
    // The props written out in full, so a message names them rather than a type of this module's.
    builder.add("declare const __manaTypes: { readonly props: (");

    if(props.kind == "type") {
      builder.add("__ManaDeclared");
    } else {
      builder.add("__ManaInputProps<typeof __manaDefinition>");
    }

    for(const model of models) {
      builder.add(` & { readonly ${JSON.stringify(model.name)}?: `);

      if(model.type)
        copy(model.type);
      else
        builder.add("unknown");

      builder.add(" }");
    }

    builder.add(") extends infer IProps ? { [TKey in keyof IProps]: IProps[TKey] } : never; readonly events: ");

    if(emits.kind == "type")
      copy(emits.type);
    else
      builder.add("object");

    builder.add(" };\n");
    builder.add("export default { ...__manaDefinition, setup: __manaSetup, __mana: __manaTypes };\n");
  } else {
    builder.add("export default { ...__manaDefinition, setup: __manaSetup };\n");
  }
}

// A prop's constructors, as `type` takes them: one, or several in an array.
function constructors(types: readonly string[]) {
  return types.length == 1 ? types.join("") : `[${types.join(", ")}]`;
}

// A change to the setup's text: what replaces the span, then, from how far into the span, its own text
// kept after that (defineExpose's arguments, after its name), or null to blank the rest of it.
interface BodyEdit {
  start: number;
  end: number;
  text: string;
  keep: number | null;
}

// The `<script setup>`'s own text, with its imports and types blanked and its macros replaced.
function setupBody(builder: ModuleBuilder, setup: FileScript, analysis: SetupAnalysis, blank: (text: string) => string) {
  const level = analysis.setup;
  const typed = setup.lang == "ts";
  const edits: BodyEdit[] = [
    ...level.imports.map(span => ({ ...span, text: "", keep: null })),
    ...typed ? [...level.types.values()].filter(type => type.kind == "alias" || type.kind == "interface").map(type => ({ ...type.span, text: "", keep: null })) : [],
    ...[...level.macros.values()].map(call => macroEdit(call, analysis)),
    ...analysis.models.map(model => ({
      start: model.call.start,
      end: model.call.end,
      text: "__manaUseModel(__manaProps, " + JSON.stringify(model.name) + ")",
      keep: null,
    })),
  ]
    .sort((a, b) => a.start - b.start)
    // An edit inside another (defineProps() inside withDefaults()) is the outer one's.
    .filter((edit, index, all) => !all.slice(0, index).some(outer => outer.start <= edit.start && edit.end <= outer.end && outer != edit));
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

// What a macro's call becomes.
function macroEdit(call: MacroCall, analysis: SetupAnalysis): BodyEdit {
  switch(call.name) {
    case "defineProps":
    case "withDefaults":
    case "defineModel":
      return { start: call.start, end: call.end, text: "__manaProps", keep: null };
    case "defineEmits":
      return { start: call.start, end: call.end, text: analysis.emits.kind == "type" ? "__manaEmit(__manaContext)" : "__manaContext.emit", keep: null };
    case "defineExpose":
      return { start: call.start, end: call.end, text: "__manaContext.expose", keep: call.name.length };
    case "defineOptions":
      return { start: call.start, end: call.end, text: "void 0", keep: null };
  }
}

// A mistake in what's read again after compile() has read it: it can't happen, but says so if it does.
const unreadable: Fail = (description, at) => {
  throw new ParseError(description, at);
};

function textOf(script: FileScript, span: ScanSpan): TypeText {
  return { text: script.source.slice(span.start, span.end), origin: script.start + span.start };
}

// The names a `<script setup>`'s template surely has: its bindings, its props and models, and the `$` ones.
// Null when its props are declared by something other than an object, whose names can't be read.
function knownNames(analysis: SetupAnalysis, setup: FileScript): ReadonlySet<string> | null {
  const { props } = analysis;
  let names: readonly string[] = [];

  if(props.kind == "type") {
    names = props.props.map(prop => prop.name);
  } else if(props.kind == "runtime") {
    const argument = textOf(setup, props.call.argument);

    if(!argument.text.trim().startsWith("{"))
      return null;

    names = objectKeys(argument, unreadable);
  }

  return new Set([...analysis.bindings, ...names, ...analysis.models.map(model => model.name), "$attrs", "$emit", "$slots"]);
}

// A plain `<script>`'s view for mana-tsc, its template checked (F17): its default export kept as
// `__manaDefault`, whose type gives the template's context and its components.
function plainModule(builder: ModuleBuilder, compiled: CompiledFile, script: FileScript) {
  let level: TopLevel | null = null;

  try {
    level = scanTopLevel(script.source, { origin: script.start, setup: false });
  } catch(error) {
    if(!(error instanceof ParseError))
      throw error;
  }

  const at = level?.exportDefault;
  const keyword = at == null ? -1 : script.source.indexOf("default", at);

  if(at == null || keyword < 0) {
    builder.copy(script.source, script.start);
    return;
  }

  builder.copy(script.source.slice(0, at), script.start);
  builder.mark("const __manaDefault =", script.start + at);
  builder.copy(script.source.slice(keyword + "default".length), script.start + keyword + "default".length);
  builder.add("\nexport default __manaDefault;\n");
  builder.add(templateHelpers("(typeof __manaDefault) extends { components?: infer IComponents } ? IComponents extends object ? IComponents : {} : {}"));
  builder.add("import type { ComponentTemplateContext as __ManaComponentContext } from \"@mana-js/mana\";\n");
  builder.add("function __manaTemplate(__ctx: __ManaComponentContext<typeof __manaDefault>) {\n");
  templateChecks({ builder, source: compiled.extract.source, nodes: compiled.extract.template.nodes, known: null, components: new Set() });
  builder.add("}\nvoid __manaTemplate;\n");
}

// A file without a script, for mana-tsc: a component with nothing in it, and its template checked (F17).
function templateOnlyModule(builder: ModuleBuilder, compiled: CompiledFile) {
  builder.add("export default {};\n");
  builder.add(templateHelpers("{}"));
  builder.add("function __manaTemplate(__ctx: __ManaTemplateContext<{}, {}, { emit(event: string, ...args: unknown[]): void }>) {\n");
  templateChecks({ builder, source: compiled.extract.source, nodes: compiled.extract.template.nodes, known: new Set(["$attrs", "$emit", "$slots"]), components: new Set() });
  builder.add("}\nvoid __manaTemplate;\n");
}
