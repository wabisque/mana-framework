import { spawnSync } from "node:child_process";
import { readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { check } from "@mana-js/testing/check";

// No DOM: mana-tsc runs in Node (F4). The two projects are in tests/fixtures/typecheck.
const warnings = [], errors = []; console.warn = m => warnings.push(m); console.error = (m, e) => errors.push(`${m} ${e?.message ?? ""}`);
const { formatProblem, typeCheck } = await import("@mana-js/compiler/internal/typecheck");
const fixtures = fileURLToPath(new URL("./fixtures/typecheck/", import.meta.url));
const command = fileURLToPath(new URL("../build/bin/mana-tsc.js", import.meta.url));
const shown = problems => problems.map(problem => formatProblem(problem, fixtures));
const run = (...args) => spawnSync(process.execPath, [command, ...args], { cwd: fixtures, encoding: "utf8" });

// ---------- A project without problems ----------
check("a clean project: nothing to report, a script's component, a template's alone, a JavaScript one's, a <script setup> with a plain <script>, used by its tag only and by its named export, one with type-only props, events and models, events, injections and a template ref by name, and templates: loops, conditions, slots, components' props, events and models, and a template alone (F17)", typeCheck({ project: `${fixtures}clean/tsconfig.json` }).length == 0, shown(typeCheck({ project: `${fixtures}clean/tsconfig.json` })).join(" | "));

// ---------- A project with them ----------
const problems = typeCheck({ project: `${fixtures}errors/tsconfig.json` });
check("each problem in its .mana file, at the line and column it's on there; a template's mistake too", shown(problems).join("\n") == [
  "errors/src/Bad.mana(7,7): error TS2322: Type 'string' is not assignable to type 'number'.",
  "errors/src/Broken.mana(3,10): error MANA: Expected </p> but found </b>.",
  "errors/src/names.ts(11,13): error TS2769: No overload matches this call.",
  "errors/src/names.ts(12,13): error TS2345: Argument of type 'string' is not assignable to parameter of type 'EventKey<[]>'.",
  "errors/src/names.ts(13,14): error TS2322: Type 'undefined' is not assignable to type 'number'.",
  "errors/src/names.ts(13,37): error TS2769: No overload matches this call.",
  "errors/src/OnlyBad.mana(2,9): error TS2339: Property 'nothing' does not exist on type 'TemplateContext<{}, {}, { emit(event: string, ...args: unknown[]): void; }>'.",
  "errors/src/OnlyBad.mana(2,20): error TS2345: Argument of type '\"Card\"' is not assignable to parameter of type '\"RouterLink\" | \"RouterView\"'.",
  "errors/src/PlainBad.mana(13,37): error TS2339: Property 'length' does not exist on type 'number'.",
  "errors/src/PlainBad.mana(13,50): error TS2551: Property 'cont' does not exist on type 'TemplateContext<{ count: Ref<number>; }, PropsOf<{ readonly step: { readonly type: NumberConstructor; readonly default: 1; }; }>, SetupContext<never>>'. Did you mean 'count'?",
  "errors/src/SetupBad.mana(8,17): error TS2552: Cannot find name 'Numbr'. Did you mean 'Number'?",
  "errors/src/SetupBad.mana(11,7): error TS2322: Type 'string' is not assignable to type 'number'.",
  "errors/src/SetupBad.mana(13,6): error TS2345: Argument of type '\"open\"' is not assignable to parameter of type '\"close\"'.",
  "errors/src/TemplateBad.mana(15,9): error TS2339: Property 'missing' does not exist on type 'TemplateContext<{ computed: { <TValue>(getter: () => TValue): Computed<TValue>; <TValue>(accessors: WritableAccessors<TValue>): WritableComputed<TValue>; }; ... 5 more ...; takes: (label: string) => string; }, PropsOf<...>, SetupContext<...>>'.",
  "errors/src/TemplateBad.mana(16,8): error TS2322: Type 'string' is not assignable to type 'number'.",
  "errors/src/TemplateBad.mana(17,4): error TS2345: Argument of type '{}' is not assignable to parameter of type '{ title: string; count?: number | undefined; } & Readonly<Record<string, unknown>>'.",
  "errors/src/TemplateBad.mana(18,4): error TS2345: Argument of type '\"Nope\"' is not assignable to parameter of type '\"RouterLink\" | \"RouterView\"'.",
  "errors/src/TemplateBad.mana(19,26): error TS2345: Argument of type '(label: string) => string' is not assignable to parameter of type '(id: number) => unknown'.",
  "errors/src/TemplateBad.mana(20,19): error TS2540: Cannot assign to 'total' because it is a read-only property.",
  "errors/src/TemplateBad.mana(21,37): error TS2551: Property 'nme' does not exist on type '{ name: string; }'. Did you mean 'name'?",
  "errors/src/TemplateBad.mana(22,32): error TS2339: Property 'key' does not exist on type 'ElementEventOf<\"click\", \"button\">'.",
  "errors/src/TypedBad.mana(10,3): error TS2322: Type 'string' is not assignable to type 'number | (() => number | undefined) | undefined'.",
  "errors/src/TypedBad.mana(15,14): error TS2345: Argument of type 'string' is not assignable to parameter of type 'number'.",
  "errors/src/TypedBad.mana(16,7): error TS2322: Type 'string | undefined' is not assignable to type 'number'.",
  "errors/src/use.ts(3,14): error TS2322: Type 'string | number' is not assignable to type 'string'.",

].join("\n"), shown(problems).join("\n"));
check("…a script's props typed where it's used: Card's count is a number, not just a Component's", problems.some(problem => problem.file?.endsWith("use.ts") && problem.text.includes("'string | number'")));
check("…a <script setup>'s mistakes where they are in it: its props' declaration, its body, and its emit() typed by defineEmits()", problems.filter(problem => problem.file?.endsWith("SetupBad.mana")).map(problem => `${problem.line},${problem.column}`).join(" ") == "8,17 11,7 13,6");
check("…type-only macros: a default of the wrong type, emit()'s arguments typed by defineEmits<…>(), a model's value by defineModel<…>() (F13, F14)", problems.filter(problem => problem.file?.endsWith("TypedBad.mana")).map(problem => `${problem.line},${problem.column}`).join(" ") == "10,3 15,14 16,7");
check("…events and injections by name, typed by the ManaEvents and ManaInjections an app declares (C20): a wrong argument, a name not declared, an injection's type", problems.filter(problem => problem.file?.endsWith("names.ts")).map(problem => `${problem.line},${problem.column}`).join(" ") == "11,13 12,13 13,14 13,37");
check("…templates (F17): a name the component doesn't have, a prop of the wrong type, a required prop left out, a tag nothing registers, a handler that takes the wrong arguments, m-model on a computed, an m-for item's type, a DOM event's type", problems.filter(problem => problem.file?.endsWith("TemplateBad.mana")).map(problem => `${problem.line},${problem.column}`).join(" ") == "15,9 16,8 17,4 18,4 19,26 20,19 21,37 22,32");
check("…a defineComponent() script's template: what setup() returns and its props, typed", problems.filter(problem => problem.file?.endsWith("PlainBad.mana")).map(problem => `${problem.line},${problem.column}`).join(" ") == "13,37 13,50");
check("…a template alone: no names but $attrs, $emit and $slots, and only the app's components", problems.filter(problem => problem.file?.endsWith("OnlyBad.mana")).map(problem => `${problem.line},${problem.column}`).join(" ") == "2,9 2,20");
check("…a file nothing imports is checked too", problems.some(problem => problem.file?.endsWith("Bad.mana")));
check("…as data: the file, line, column, code and category", JSON.stringify(Object.keys(problems[0]).sort()) == '["category","code","column","file","line","text"]' && problems[0].file == `${fixtures}errors/src/Bad.mana` && problems[0].category == "error");
check("nothing is written: TypeScript reads the scripts through the API", readdirSync(`${fixtures}errors/src`).sort().join() == "Bad.mana,Broken.mana,Card.mana,Logo.mana,Need.mana,OnlyBad.mana,PlainBad.mana,SetupBad.mana,TemplateBad.mana,TypedBad.mana,names.ts,use.ts");

// ---------- The command ----------
let result = run("-p", "errors/tsconfig.json");
check("mana-tsc -p: tsc's format, its summary, and exit code 1", result.status == 1 && result.stdout == [
  "errors/src/Bad.mana(7,7): error TS2322: Type 'string' is not assignable to type 'number'.",
  "errors/src/Broken.mana(3,10): error MANA: Expected </p> but found </b>.",
  "errors/src/names.ts(11,13): error TS2769: No overload matches this call.",
  "errors/src/names.ts(12,13): error TS2345: Argument of type 'string' is not assignable to parameter of type 'EventKey<[]>'.",
  "errors/src/names.ts(13,14): error TS2322: Type 'undefined' is not assignable to type 'number'.",
  "errors/src/names.ts(13,37): error TS2769: No overload matches this call.",
  "errors/src/OnlyBad.mana(2,9): error TS2339: Property 'nothing' does not exist on type 'TemplateContext<{}, {}, { emit(event: string, ...args: unknown[]): void; }>'.",
  "errors/src/OnlyBad.mana(2,20): error TS2345: Argument of type '\"Card\"' is not assignable to parameter of type '\"RouterLink\" | \"RouterView\"'.",
  "errors/src/PlainBad.mana(13,37): error TS2339: Property 'length' does not exist on type 'number'.",
  "errors/src/PlainBad.mana(13,50): error TS2551: Property 'cont' does not exist on type 'TemplateContext<{ count: Ref<number>; }, PropsOf<{ readonly step: { readonly type: NumberConstructor; readonly default: 1; }; }>, SetupContext<never>>'. Did you mean 'count'?",
  "errors/src/SetupBad.mana(8,17): error TS2552: Cannot find name 'Numbr'. Did you mean 'Number'?",
  "errors/src/SetupBad.mana(11,7): error TS2322: Type 'string' is not assignable to type 'number'.",
  "errors/src/SetupBad.mana(13,6): error TS2345: Argument of type '\"open\"' is not assignable to parameter of type '\"close\"'.",
  "errors/src/TemplateBad.mana(15,9): error TS2339: Property 'missing' does not exist on type 'TemplateContext<{ computed: { <TValue>(getter: () => TValue): Computed<TValue>; <TValue>(accessors: WritableAccessors<TValue>): WritableComputed<TValue>; }; ... 5 more ...; takes: (label: string) => string; }, PropsOf<...>, SetupContext<...>>'.",
  "errors/src/TemplateBad.mana(16,8): error TS2322: Type 'string' is not assignable to type 'number'.",
  "errors/src/TemplateBad.mana(17,4): error TS2345: Argument of type '{}' is not assignable to parameter of type '{ title: string; count?: number | undefined; } & Readonly<Record<string, unknown>>'.",
  "errors/src/TemplateBad.mana(18,4): error TS2345: Argument of type '\"Nope\"' is not assignable to parameter of type '\"RouterLink\" | \"RouterView\"'.",
  "errors/src/TemplateBad.mana(19,26): error TS2345: Argument of type '(label: string) => string' is not assignable to parameter of type '(id: number) => unknown'.",
  "errors/src/TemplateBad.mana(20,19): error TS2540: Cannot assign to 'total' because it is a read-only property.",
  "errors/src/TemplateBad.mana(21,37): error TS2551: Property 'nme' does not exist on type '{ name: string; }'. Did you mean 'name'?",
  "errors/src/TemplateBad.mana(22,32): error TS2339: Property 'key' does not exist on type 'ElementEventOf<\"click\", \"button\">'.",
  "errors/src/TypedBad.mana(10,3): error TS2322: Type 'string' is not assignable to type 'number | (() => number | undefined) | undefined'.",
  "errors/src/TypedBad.mana(15,14): error TS2345: Argument of type 'string' is not assignable to parameter of type 'number'.",
  "errors/src/TypedBad.mana(16,7): error TS2322: Type 'string | undefined' is not assignable to type 'number'.",
  "errors/src/use.ts(3,14): error TS2322: Type 'string | number' is not assignable to type 'string'.",

  "",
  "Found 25 errors in 9 files.",
  "",
].join("\n"), result.stdout + result.stderr);
result = run("--project", "clean/tsconfig.json");
check("…a clean project: nothing printed, exit code 0", result.status == 0 && result.stdout == "" && result.stderr == "", result.stdout + result.stderr);
result = run("-p");
check("…-p without a path: says so, exit code 2", result.status == 2 && result.stderr == "mana-tsc: -p needs the path of a tsconfig.json.\n", result.stderr);

// A project without TypeScript 7's API: `typescript` made unresolvable for the command, as it is there.
{
  const hook = "data:text/javascript," + encodeURIComponent(`import { registerHooks } from "node:module";
registerHooks({ resolve(specifier, context, next) {
  if(specifier.startsWith("typescript")) throw Object.assign(new Error(\`Cannot find package '\${specifier}'\`), { code: "ERR_MODULE_NOT_FOUND" });
  return next(specifier, context);
} });`);
  const bare = spawnSync(process.execPath, ["--import", hook, command, "-p", "clean/tsconfig.json"], { cwd: fixtures, encoding: "utf8" });
  check("…without TypeScript 7: says what to install, exit code 2, no stack trace", bare.status == 2 && bare.stderr.startsWith("mana-tsc: it needs TypeScript 7's API") && !bare.stderr.includes("    at "), bare.stderr);
}

check("no warnings or errors", !warnings.length && !errors.length, [...warnings, ...errors].join(" | "));
