import { lineAndColumn } from "@mana-js/parser/internal/source";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import type { Diagnostic } from "typescript/unstable/sync";
import { API, DiagnosticCategory } from "typescript/unstable/sync";

import type {
  TypeCheckOptions,
  TypeCheckProblem,
} from "#compiler";
import { CompileError } from "#compiler";
import { compile } from "#internal/compiler";
import { scriptModule } from "#internal/setup";

// What a `.mana` file's script is to TypeScript: its module (scriptModule()), the file's text around it
// blanked to spaces, line breaks kept, so an offset in a plain script is the same offset in the file, and
// one in what a `<script setup>` becomes is placed back where it came from (`position`); or, for a file
// with no script, a component with nothing in it.
interface ScriptView {
  text: string;
  position(offset: number): number;
  mistake: TypeCheckProblem | null;
}

const EMPTY_COMPONENT = "export default {};\n";

// Type-checks a project with its `.mana` files (F4), with TypeScript 7's own compiler, through its API:
// each `.mana` file's TypeScript script is, to TypeScript, a file beside it, `Button.mana.ts` — which an
// import of `./Button.mana` finds, as TypeScript tries a `.ts` after an unknown extension — so a component's
// props are typed where it's used. Nothing is written to disk: TypeScript reads those files through the
// API's file system, and lists them with their directory's, so the tsconfig's `include` takes them in.
// A problem in one is placed in its `.mana` file; a mistake in a file's template or blocks is one too.
export function typeCheck(options: TypeCheckOptions): TypeCheckProblem[] {
  const config = resolve(options.project);
  const root = dirname(config);
  const views = new Map<string, ScriptView | null>();
  const texts = new Map<string, string>();

  // A `.mana` file's view, for the `.mana.ts` path TypeScript asks about; null if there's no such file, or
  // its script is JavaScript, which `@mana-js/mana/client` types instead.
  const view = (path: string) => {
    const file = path.endsWith(".mana.ts") ? path.slice(0, -3) : null;

    if(!file || !existsSync(file))
      return null;

    if(!views.has(file))
      views.set(file, scriptView(file, root));

    return views.get(file) ?? null;
  };

  const api = new API({
    cwd: root,
    fs: {
      fileExists: path => view(path) ? true : undefined,
      readFile: path => view(path)?.text,
      getAccessibleEntries: directory => withScripts(directory),
    },
  });

  try {
    const snapshot = api.updateSnapshot({ openProjects: [config] });
    const project = snapshot.getProject(config);

    if(!project)
      throw new Error(`mana-tsc: there's no TypeScript project at ${config}.`);

    const { program } = project;
    const seen = new Set<string>();
    const problems: TypeCheckProblem[] = [];
    const diagnostics = [
      ...program.getConfigFileParsingDiagnostics(),
      ...program.getProgramDiagnostics(),
      ...program.getGlobalDiagnostics(),
      ...program.getSyntacticDiagnostics(),
      ...program.getSemanticDiagnostics(),
    ];

    for(const diagnostic of diagnostics) {
      const problem = placed(diagnostic, texts, views);
      const key = `${problem.file}:${problem.line}:${problem.column}:${problem.code}:${problem.text}`;

      if(!seen.has(key)) {
        seen.add(key);
        problems.push(problem);
      }
    }

    for(const found of views.values()) {
      if(found?.mistake)
        problems.push(found.mistake);
    }

    return problems.sort((a, b) => (a.file ?? "").localeCompare(b.file ?? "") || (a.line ?? 0) - (b.line ?? 0) || (a.column ?? 0) - (b.column ?? 0));
  } finally {
    api.close();
  }
}

// A problem as `tsc` writes it, so editors' problem matchers read it: `src/components/Button.mana(14,7):
// error TS2322: Type 'string' is not assignable to type 'number'.`, its path from `from`.
export function formatProblem(problem: TypeCheckProblem, from: string) {
  const where = problem.file == null
    ? ""
    : `${relative(from, problem.file)}${problem.line == null ? "" : `(${problem.line},${problem.column})`}: `;

  return `${where}${problem.category} ${problem.code}: ${problem.text}`;
}

// A `.mana` file's script as TypeScript sees it, and any mistake compiling the file.
function scriptView(file: string, root: string): ScriptView {
  const source = readFileSync(file, "utf8");

  try {
    const module = scriptModule(compile(source, { file: relative(root, file) }), "offsets");

    if(!module || module.lang == "js")
      return { text: EMPTY_COMPONENT, position: () => 0, mistake: null };

    return {
      text: module.code,
      position: offset => module.position(offset),
      mistake: null,
    };
  } catch(error) {
    if(!(error instanceof CompileError))
      throw error;

    return {
      text: EMPTY_COMPONENT,
      position: () => 0,
      mistake: {
        file,
        line: error.line,
        column: error.column,
        code: "MANA",
        category: "error",
        text: `${error.description}.`,
      },
    };
  }
}

// A directory's entries with a `.mana.ts` beside each `.mana` file; left to TypeScript where there's none.
function withScripts(directory: string) {
  if(directory.split(/[\\/]/).includes("node_modules") || !existsSync(directory))
    return undefined;

  const entries = readdirSync(directory, { withFileTypes: true });

  if(!entries.some(entry => entry.name.endsWith(".mana")))
    return undefined;

  const isDirectory = (name: string) => statSync(join(directory, name), { throwIfNoEntry: false })?.isDirectory() ?? false;
  const files = entries.filter(entry => !isDirectory(entry.name)).map(entry => entry.name);

  return {
    files: [...files, ...files.filter(name => name.endsWith(".mana")).map(name => `${name}.ts`)],
    directories: entries.filter(entry => isDirectory(entry.name)).map(entry => entry.name),
  };
}

// A diagnostic as a problem: at its line and column, in its `.mana` file if it's in one's script.
function placed(diagnostic: Diagnostic, texts: Map<string, string>, views: ReadonlyMap<string, ScriptView | null>): TypeCheckProblem {
  const name = diagnostic.fileName ?? null;
  const file = name?.endsWith(".mana.ts") && existsSync(name.slice(0, -3)) ? name.slice(0, -3) : name;
  const view = name != file && file != null ? views.get(file) : null;
  let text = file == null ? null : texts.get(file) ?? null;

  if(file != null && text == null && existsSync(file)) {
    text = readFileSync(file, "utf8");
    texts.set(file, text);
  }

  const point = text == null ? null : lineAndColumn(text, view ? view.position(diagnostic.pos) : diagnostic.pos);

  return {
    file,
    line: point?.line ?? null,
    column: point?.column ?? null,
    code: `TS${diagnostic.code}`,
    category: categoryOf(diagnostic.category),
    text: diagnostic.text,
  };
}

function categoryOf(category: DiagnosticCategory): TypeCheckProblem["category"] {
  switch(category) {
    case DiagnosticCategory.Error:
      return "error";
    case DiagnosticCategory.Warning:
      return "warning";
    case DiagnosticCategory.Suggestion:
      return "suggestion";
    default:
      return "message";
  }
}
