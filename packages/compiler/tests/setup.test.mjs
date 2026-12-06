// How the compiler reads a `<script setup>` (F10): the values its template can use, found by reading the
// script's top level as JavaScript and TypeScript are read; and the module it becomes, line for line.
import { check } from "@mana-js/testing/check";

const { compile, partSource } = await import("@mana-js/compiler");
const { scriptModule } = await import("#internal/setup");

const bindingsOf = (body, plain = null) => compile(`<template><p></p></template>${plain == null ? "" : `<script lang="ts">${plain}</script>`}<script setup lang="ts">${body}</script>`, { file: "A.mana" }).bindings?.join() ?? "none";

// ---------- What the template gets ----------
check("declarations: const, let, var, functions, classes, enums", bindingsOf("const a = 1; let b; var c = 2;\nfunction d() {}\nasync function e() {}\nfunction* f() {}\nclass G {}\nabstract class H {}\nenum I { X }\nconst enum J { Y }") == "a,b,c,d,e,f,G,H,I,J", bindingsOf("const a = 1; let b; var c = 2;\nfunction d() {}\nasync function e() {}\nfunction* f() {}\nclass G {}\nabstract class H {}\nenum I { X }\nconst enum J { Y }"));
check("several declarators, with types and generics whose commas aren't the declaration's", bindingsOf("const a: Map<string, number> = new Map<string, number>(), b = [1, 2], c: { x: number; y: string } = { x: 1, y: '' };") == "a,b,c", bindingsOf("const a: Map<string, number> = new Map<string, number>(), b = [1, 2], c: { x: number; y: string } = { x: 1, y: '' };"));
check("patterns: nested, renamed, defaults, rest, computed keys, holes", bindingsOf("const { a, b: { c }, d = { e: 1 }, [key]: f, 'g-h': i, ...j } = x;\nconst [k, , l = [1, 2], ...m] = y;") == "a,c,d,f,i,j,k,l,m", bindingsOf("const { a, b: { c }, d = { e: 1 }, [key]: f, 'g-h': i, ...j } = x;\nconst [k, , l = [1, 2], ...m] = y;"));
check("imports: default, named, renamed, namespace; not their types", bindingsOf('import A from "a";\nimport B, { c, d as e, type F, type G as H, type as i } from "b";\nimport * as J from "j";\nimport type { K } from "k";\nimport type L from "l";\nimport "side";') == "A,B,c,e,i,J", bindingsOf('import A from "a";\nimport B, { c, d as e, type F, type G as H, type as i } from "b";\nimport * as J from "j";\nimport type { K } from "k";\nimport type L from "l";\nimport "side";'));
check("not types, interfaces, declarations, or what's inside functions and blocks", bindingsOf("type A = { b: string };\ninterface C { d: number }\ndeclare const e: number;\nfunction f() { const g = 1; }\nif(true) { var h = 1; }\nfor(const i of []) {}\nnamespace N {}") == "f", bindingsOf("type A = { b: string };\ninterface C { d: number }\ndeclare const e: number;\nfunction f() { const g = 1; }\nif(true) { var h = 1; }\nfor(const i of []) {}\nnamespace N {}"));
check("strings, template literals, regular expressions and comments hide what's in them", bindingsOf("const a = '{ const b = 1;';\nconst c = `${ { d: '}' } } const e = 1`;\nconst f = /}{ const g = 1;/g;\nconst h = a / 2 / 3; // const i = 1;\n/* const j = 1; */ const k = 0;") == "a,c,f,h,k", bindingsOf("const a = '{ const b = 1;';\nconst c = `${ { d: '}' } } const e = 1`;\nconst f = /}{ const g = 1;/g;\nconst h = a / 2 / 3; // const i = 1;\n/* const j = 1; */ const k = 0;"));
check("statements without semicolons", bindingsOf("const a = 1\nconst b = a\n  + 2\nlet c\nfunction d() {}\nconst e = () => {}\nclass F {}") == "a,b,c,d,e,F", bindingsOf("const a = 1\nconst b = a\n  + 2\nlet c\nfunction d() {}\nconst e = () => {}\nclass F {}"));
check("an expression that isn't a declaration: a member called `import`, `import()`, `import.meta`", bindingsOf("const a = x.import;\nconst b = import('c');\nconst d = import.meta.url;") == "a,b,d");
check("the plain script's first, exports included, then the setup's, each once", bindingsOf("const b = 2; const a = 3;", "export const a = 1;\nexport function f() {}\nexport type T = string;\nexport { a as z };\nconst b = 1;") == "a,f,b", bindingsOf("const b = 2; const a = 3;", "export const a = 1;\nexport function f() {}\nexport type T = string;\nexport { a as z };\nconst b = 1;"));
check("the macros' variables, not the macros", bindingsOf("const props = defineProps({});\nconst emit = defineEmits([]);\ndefineExpose({});\ndefineOptions({});") == "props,emit");
check("a file without <script setup> has none: its setup() returns them", compile("<template><p></p></template><script>export default {};</script>", { file: "A.mana" }).bindings === null);

// ---------- The module ----------
const file = `<template>
  <p>{{ a }}</p>
</template>

<script setup lang="ts">
import { ref } from "@mana-js/mana";
const props = defineProps({
  a: { type: String },
});
const b = ref(props.a);
</script>
`;
const compiled = compile(file, { file: "A.mana" });
const lines = partSource(compiled, { type: "script" }).split("\n");
check("every line of the setup's body on its line in the file", lines[9] == "const b = ref(props.a);" && lines[6] == "const props = __manaProps", lines.slice(4, 11).join(" / "));
check("…setup() opening on the tag's line, returning on the closing tag's", lines[4].startsWith("function __manaSetup(") && lines[10].trim() == "return { ref, props, b }; }", lines[10]);
check("…the imports after it, at the module's top level, and the component from the macros", lines.slice(11).join("\n").includes('import { ref } from "@mana-js/mana";') && lines.join("\n").includes("  props: {\n    ...({\n  a: { type: String },\n}),\n  },") && lines.join("\n").includes("export default { ...__manaDefinition, setup: __manaSetup };"), lines.slice(11).join("\n"));
const exact = scriptModule(compiled, "offsets");
const at = text => exact.code.indexOf(text);
check("for mana-tsc: each part placed back where it is in the file, the props' declaration where it was written", exact.position(at("const b")) == file.indexOf("const b") && exact.position(at("a: { type: String }")) == file.indexOf("a: { type: String }") && exact.position(at('import { ref }')) == file.indexOf('import { ref }'));
check("…the text around it blanked to spaces, so a plain script's offsets are the file's", (() => { const plain = compile('<template><p></p></template>\n<script lang="ts">const x = 1;</script>', { file: "P.mana" }); const module = scriptModule(plain, "offsets"); return module.code.indexOf("const x") == plain.extract.source.indexOf("const x") && module.position(module.code.indexOf("x =")) == plain.extract.source.indexOf("x ="); })());

const js = compile('<template><p></p></template>\n<script setup>\nconst a = defineProps({ b: { type: Number } });\n</script>', { file: "J.mana" });
check("the script part's language, the two scripts' (or null without one)", compiled.lang == "ts" && js.lang == "js" && compile("<template><p></p></template>", { file: "N.mana" }).lang === null);
check("JavaScript: no types in what it adds", !partSource(js, { type: "script" }).includes("Parameters<") && partSource(js, { type: "script" }).includes("function __manaSetup(__manaProps, __manaContext) {"));
check("defineExpose() becomes the context's expose(), its arguments where they were", partSource(compile('<template><p></p></template>\n<script setup lang="ts">\nconst a = 1;\ndefineExpose({ a });\n</script>', { file: "E.mana" }), { type: "script" }).split("\n")[3] == "__manaContext.expose({ a });");

// ---------- Types (F13, F14) ----------
const typedFile = (body, plain = "") => compile(`<template><p></p></template>${plain ? `<script lang="ts">${plain}</script>` : ""}<script setup lang="ts">\n${body}\n</script>`, { file: "T.mana" });
const propsIn = (body, plain) => {
  const code = partSource(typedFile(body, plain), { type: "script" });
  const block = /props: \{\n([\s\S]*?)\n  \},/.exec(code)?.[1] ?? "";

  return block.split("\n").map(line => line.trim().replace(/,$/, "")).join(" | ");
};
check("a props type's runtime props: each constructor, required unless optional", propsIn("defineProps<{ a: string; b?: number; c: boolean; 'd-e'?: Date; f: string[]; g: readonly number[]; h: Array<string>; i: [number, string]; j: { k: string }; l: () => void; m(x: number): void; n: Map<string, number>; o: Record<string, number> }>();") == '"a": { type: String, required: true } | "b": { type: Number } | "c": { type: Boolean, required: true } | "d-e": { type: Date } | "f": { type: Array, required: true } | "g": { type: Array, required: true } | "h": { type: Array, required: true } | "i": { type: Array, required: true } | "j": { type: Object, required: true } | "l": { type: Function, required: true } | "m": { type: Function, required: true } | "n": { type: Map, required: true } | "o": { type: Object, required: true }', propsIn("defineProps<{ a: string; b?: number; c: boolean; 'd-e'?: Date; f: string[]; g: readonly number[]; h: Array<string>; i: [number, string]; j: { k: string }; l: () => void; m(x: number): void; n: Map<string, number>; o: Record<string, number> }>();"));
check("…unions: literals as their constructors, null and undefined left out, anything unknown no check at all", propsIn('defineProps<{ a: "x" | "y"; b: 1 | -2 | "z"; c?: string | null; d: string | boolean; e: any; f: unknown; g: Imported; h: keyof Foo; i: string | Imported }>();') == '"a": { type: String, required: true } | "b": { type: [Number, String], required: true } | "c": { type: String } | "d": { type: [String, Boolean], required: true } | "e": { required: true } | "f": { required: true } | "g": { required: true } | "h": { required: true } | "i": { required: true }', propsIn('defineProps<{ a: "x" | "y"; b: 1 | -2 | "z"; c?: string | null; d: string | boolean; e: any; f: unknown; g: Imported; h: keyof Foo; i: string | Imported }>();'));
check("…types the file declares: aliases followed, interfaces objects, a class from the plain script its own, enums unchecked", propsIn("type Id = string | number;\ninterface Line { a: number }\ndefineProps<{ id: Id; line: Line; at: Point; kind: Kind; local: Local }>();\nclass Local {}", "export class Point {}\nexport enum Kind { A }") == '"id": { type: [String, Number], required: true } | "line": { type: Object, required: true } | "at": { type: Point, required: true } | "kind": { required: true } | "local": { required: true }', propsIn("type Id = string | number;\ninterface Line { a: number }\ndefineProps<{ id: Id; line: Line; at: Point; kind: Kind; local: Local }>();\nclass Local {}", "export class Point {}\nexport enum Kind { A }"));
check("…a props type named: an interface with what it extends, an alias, `&`, Partial<>", propsIn("interface Base { a: string }\ninterface Props extends Base { b?: number }\ntype More = { c: boolean };\ndefineProps<Props & Partial<More>>();") == '"a": { type: String, required: true } | "b": { type: Number } | "c": { type: Boolean }', propsIn("interface Base { a: string }\ninterface Props extends Base { b?: number }\ntype More = { c: boolean };\ndefineProps<Props & Partial<More>>();"));
check("…members a line each, without separators", propsIn("defineProps<{\n  a: string\n  b?: (x: number) => void\n  c: {\n    d: string\n  }\n}>();") == '"a": { type: String, required: true } | "b": { type: Function } | "c": { type: Object, required: true }', propsIn("defineProps<{\n  a: string\n  b?: (x: number) => void\n  c: {\n    d: string\n  }\n}>();"));
check("withDefaults(): a defaulted prop isn't required, its default the object's", propsIn("withDefaults(defineProps<{ a?: number; b: string }>(), { a: 1, b: 'x' });") == '"a": { type: Number, default: __manaDefaults["a"] } | "b": { type: String, default: __manaDefaults["b"] }');
const eventsIn = body => /emits: (\[.*\])/.exec(partSource(typedFile(body), { type: "script" }))?.[1];
check("an events type's names: a property each, or the call signatures' first parameter", eventsIn("defineEmits<{ close: []; 'item-picked': [id: number] }>();") == '["close", "item-picked"]' && eventsIn('defineEmits<{ (event: "a" | "b", id: number): void; (event: "c"): void }>();') == '["a", "b", "c"]', eventsIn('defineEmits<{ (event: "a" | "b", id: number): void; (event: "c"): void }>();'));
check("defineModel(): a model prop for each, its name, its type's constructor and its options", propsIn('defineModel<string>();\ndefineModel<number>("count", { required: true });\ndefineModel("free");') == '"modelValue": { model: true, type: String } | "count": { model: true, type: Number, ...({ required: true }) } | "free": { model: true }', propsIn('defineModel<string>();\ndefineModel<number>("count", { required: true });\ndefineModel("free");'));
check("…beside declared props", propsIn("defineProps({ a: { type: String } });\ndefineModel<boolean>();") == '...({ a: { type: String } }) | "modelValue": { model: true, type: Boolean }');
const hoisted = partSource(typedFile("interface Line { a: number }\ntype Id = string;\nconst line: Line = { a: 1 };"), { type: "script" });
check("types and interfaces move to the module's top level, where the macros' types can name them", /function __manaSetup[\s\S]*\n\n\nconst line: Line/.test(hoisted) && hoisted.split("return {")[1].includes("interface Line { a: number }\ntype Id = string;"), hoisted);
check("…and aren't the template's", typedFile("interface Line { a: number }\ntype Id = string;\nconst line = 1;").bindings.join() == "line");
check("…typed as written, undefined too unless it's required, defaulted or a Boolean", (() => { const code = partSource(typedFile('const a = defineModel<string>();\nconst b = defineModel<number>("b", { default: 0 });\nconst c = defineModel<boolean>("c");'), { type: "script" }); return code.includes('& { "modelValue": string | undefined } & { "b": number } & { "c": boolean };'); })());
