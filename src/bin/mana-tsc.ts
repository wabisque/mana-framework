#!/usr/bin/env node
// `mana-tsc` (F4): type-checks a project with its `.mana` files, as `tsc --noEmit` checks one without them.
// `mana-tsc` checks the tsconfig.json where it's run; `mana-tsc -p path/to/tsconfig.json` another. It
// prints what it finds as `tsc` does, and fails (exit code 1) when there's an error.
import { spawnSync } from "node:child_process";
import process from "node:process";
import { fileURLToPath } from "node:url";

// TypeScript 7's server writes to this command's stderr, and when it's stopped while still busy (which is
// how a check ends) it can print "context canceled", which means nothing to whoever ran mana-tsc. So the
// command runs itself again, as a child whose stderr it reads, and passes on everything but that line.
if(process.env.MANA_TSC_CHILD != "1") {
  const child = spawnSync(process.execPath, [...process.execArgv, fileURLToPath(import.meta.url), ...process.argv.slice(2)], {
    encoding: "utf8",
    env: {
      ...process.env,
      MANA_TSC_CHILD: "1",
    },
    stdio: ["inherit", "inherit", "pipe"],
  });

  if(child.error)
    throw child.error;

  process.stderr.write(child.stderr.replace(/^context canceled\n/gm, ""));
  process.exit(child.status ?? 1);
}

// TypeScript 7's API is an optional peer of Mana's, needed only here, so it's loaded as the command runs:
// a project without it, or with an older TypeScript, is told so plainly, not with a stack trace.
async function loadChecker() {
  try {
    return await import("#internal/typecheck");
  } catch(error) {
    if(error instanceof Error && error.message.includes("typescript")) {
      console.error("mana-tsc: it needs TypeScript 7's API; install it in the project: npm install --save-dev typescript@~7.0.2");
      process.exit(2);
    }

    throw error;
  }
}

const { formatProblem, typeCheck } = await loadChecker();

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
