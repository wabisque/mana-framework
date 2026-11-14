#!/usr/bin/env node
// `mana-tsc` (F4): type-checks a project with its `.mana` files, as `tsc --noEmit` checks one without them.
// `mana-tsc` checks the tsconfig.json where it's run; `mana-tsc -p path/to/tsconfig.json` another. It
// prints what it finds as `tsc` does, and fails (exit code 1) when there's an error.
import { formatProblem, typeCheck } from "#internal/typecheck";

const args = process.argv.slice(2);
const flag = args.findIndex(arg => arg == "-p" || arg == "--project");
const project = flag < 0 ? "tsconfig.json" : args[flag + 1];

if(project == null) {
  console.error("mana-tsc: -p needs the path of a tsconfig.json.");
  process.exit(2);
}

const problems = typeCheck({ project });
const errors = problems.filter(problem => problem.category == "error");
const files = new Set(errors.map(problem => problem.file ?? ""));

for(const problem of problems)
  console.log(formatProblem(problem, process.cwd()));

if(errors.length)
  console.log(`\nFound ${errors.length} ${errors.length == 1 ? "error" : "errors"}${files.size == 1 ? " in 1 file" : ` in ${files.size} files`}.`);

process.exitCode = errors.length ? 1 : 0;
