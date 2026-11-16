/*
 * The guide's samples, run against the package (N6), so nothing it shows is wrong. Every fenced block in
 * the READMEs (the repository's and this package's) and docs/guide/*.md written as js, ts, html or mana is
 * a sample; any other language (sh, json, css, ini…) is only shown.
 *
 * - A second word in the fence names a file (```mana src/Counter.mana). Named files build up through a
 *   page, a later block of the same name replacing the earlier one, and each sample gets all of them.
 * - What a block is goes by its file name, else its language: a .mana file (or a mana block) is a
 *   component, a js or ts one a module, an html one a page. The guide writes .mana files as html blocks
 *   named `….mana`, since Markdown highlights html and knows nothing of mana.
 * - A block with no name is a sample on its own: a module is imported, a component mounted on #app, and
 *   a page loaded (its scripts run, with the built files).
 * - A hidden comment after a block, `<!-- test` up to `-->`, runs the files so far: the page, if there is
 *   one, and the last module or component (or the file named after `test`), a component being mounted
 *   on #app. Its lines are an async function body, with helpers (see support/guide-sample.mjs). Each
 *   named file must be followed by a test, or a sample without a name, before the page ends.
 * - `// logs …` at the end of a line of the code says what it logs, in order.
 *
 * Each sample runs in a process of its own, and nothing may warn or report an error that its test didn't
 * claim. The TypeScript and .mana samples are then type-checked together, as mana-tsc checks a project.
 */
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { after, describe, test } from "node:test";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";

const run = promisify(execFile);
// The package, which the samples import, and the repository, where the pages are.
const root = fileURLToPath(new URL("../", import.meta.url));
const repository = fileURLToPath(new URL("../../../", import.meta.url));
const runner = fileURLToPath(new URL("./support/guide-sample.mjs", import.meta.url));
const RUNNABLE = new Set(["html", "js", "mana", "ts"]);

const pages = [
  "README.md",
  "packages/mana/README.md",
  ...readdirSync(join(repository, "docs/guide")).filter((name) => name.endsWith(".md")).sort().map((name) => `docs/guide/${name}`),
];

// What a block is: a component (a .mana file, or a mana block), a module (js or ts) or a page (html), by
// its file name when it has one, else by its language.
function kindOf({ lang, name }) {
  const extension = name ? /\.(\w+)$/.exec(name)?.[1] ?? "" : lang;

  if(extension == "mana")
    return "component";

  if(extension == "html")
    return "page";

  return ["js", "mjs", "ts"].includes(extension) ? "module" : null;
}

// Reads a page's samples.
function samplesOf(page) {
  const lines = readFileSync(join(repository, page), "utf8").split("\n");
  const files = new Map();
  const samples = [];
  let pending = null;
  let latest = null;

  const sample = (line, entry, test, extra = []) => {
    const all = [...files.values(), ...extra];
    const html = all.find((file) => file.kind == "page");
    const main = all.find((file) => file.name == entry);

    samples.push({
      line,
      files: all.filter((file) => file.kind != "page"),
      page: html?.code ?? null,
      entry,
      test,
      logs: main ? logsOf(main) : [],
    });
    pending = null;
  };

  for(let index = 0; index < lines.length; index++) {
    const fence = /^```(\w+)(?:\s+(\S+))?\s*$/.exec(lines[index]);

    if(fence) {
      const start = index + 1;
      const body = [];

      while(++index < lines.length && !/^```\s*$/.test(lines[index]))
        body.push(lines[index]);

      const [, lang, name] = fence;

      if(!RUNNABLE.has(lang))
        continue;

      const block = { lang, name, code: body.join("\n") + "\n", line: start };

      block.kind = kindOf(block);
      assert.ok(block.kind, `${page}:${start}: a ${lang} block named ${name} isn't a component, module or page`);
      assert.ok(block.kind != "page" || /^<!doctype html>/i.test(block.code), `${page}:${start}: a page starts with <!doctype html>`);

      if(name) {
        files.set(name, block);
        pending ??= start;

        if(block.kind != "page")
          latest = name;

        continue;
      }

      // A sample of its own, with the page's named files beside it. A page stands for index.html.
      const test = testAfter(lines, index);
      const own = { ...block, name: block.kind == "page" ? "index.html" : block.kind == "component" ? "Sample.mana" : `sample.${lang == "ts" ? "ts" : "mjs"}` };

      sample(start, block.kind == "page" ? null : own.name, test?.code ?? null, [own]);

      if(test)
        index = test.end;

      continue;
    }

    if(/^<!-- test(?:\s+\S+)?\s*$/.test(lines[index])) {
      const test = testAfter(lines, index - 1);

      sample(index + 1, test.entry ?? latest, test.code);
      index = test.end;
    }
  }

  assert.equal(pending, null, `${page}:${pending}: named files that no test runs`);

  return samples;
}

// The `<!-- test … -->` comment right after line `index` (blank lines between allowed), if there is one.
function testAfter(lines, index) {
  let start = index + 1;

  while(start < lines.length && lines[start].trim() == "")
    start++;

  const open = /^<!-- test(?:\s+(\S+))?\s*$/.exec(lines[start] ?? "");

  if(!open)
    return null;

  let end = start + 1;

  while(end < lines.length && lines[end].trim() != "-->")
    end++;

  return { entry: open[1] ?? null, code: lines.slice(start + 1, end).join("\n"), end };
}

function logsOf(block) {
  if(!block || (block.lang != "js" && block.lang != "ts"))
    return [];

  return block.code.split("\n").flatMap((line) => {
    const note = /\/\/ logs (.+)$/.exec(line);

    return note ? [note[1].trim()] : [];
  });
}

// A folder for the samples, with node_modules/@mana-js/mana linking here, so they import the package by name.
const scratch = mkdtempSync(join(tmpdir(), "mana-guide-"));

mkdirSync(join(scratch, "node_modules/@mana-js"), { recursive: true });
symlinkSync(root, join(scratch, "node_modules/@mana-js/mana"), "dir");
after(() => process.env.KEEP_GUIDE || rmSync(scratch, { recursive: true, force: true }));

// Every page's samples, their files written out before any test runs.
const typed = [];
let count = 0;

const suites = pages.map((page) => ({
  page,
  samples: samplesOf(page).map((sample) => {
    const dir = join(scratch, `sample-${++count}`);

    mkdirSync(dir);

    for(const file of sample.files) {
      mkdirSync(dirname(join(dir, file.name)), { recursive: true });
      writeFileSync(join(dir, file.name), file.code);
    }

    if(sample.files.some((file) => file.lang == "ts" || file.kind == "component"))
      typed.push(`sample-${count}`);

    return { ...sample, dir };
  }),
}));

for(const { page, samples } of suites) {
  describe(page, { concurrency: 4 }, () => {
    for(const sample of samples) {
      test(`line ${sample.line}`, async () => {
        const specFile = join(sample.dir, "spec.json");

        writeFileSync(specFile, JSON.stringify({ ...sample, files: undefined }));

        await run(process.execPath, [runner, specFile], { cwd: sample.dir });

        const { failure } = JSON.parse(readFileSync(join(sample.dir, "result.json"), "utf8"));

        assert.equal(failure, null, `${page}:${sample.line}\n${failure}`);
      });
    }
  });
}

// The TypeScript in them, as mana-tsc checks a project: every sample's .ts and .mana files.
test("the TypeScript samples type-check", { skip: !typed.length }, async () => {
  const { typeCheck, formatProblem } = await import("@mana-js/compiler/internal/typecheck");

  writeFileSync(join(scratch, "tsconfig.json"), JSON.stringify({
    compilerOptions: {
      target: "es2023",
      module: "esnext",
      lib: ["ES2023", "DOM", "DOM.Iterable"],
      types: ["@mana-js/mana/client"],
      moduleResolution: "bundler",
      allowImportingTsExtensions: true,
      verbatimModuleSyntax: true,
      moduleDetection: "force",
      strict: true,
      noEmit: true,
      skipLibCheck: true,
      noUnusedLocals: true,
      noUnusedParameters: true,
    },
    include: typed.map((dir) => `${dir}/**/*`),
    exclude: ["**/vite.config.ts", "**/*.js", "**/*.mjs"],
  }));

  const problems = typeCheck({ project: join(scratch, "tsconfig.json") });

  // Two samples show a mistake on purpose, which mana-tsc reports (F17): a string for a number prop, and an
  // item a type guard turns down. Any other problem is the guide's.
  const deliberate = [
    /^sample-\d+\/Totals\.mana\(16,9\): error TS2322: Type 'string' is not assignable to type 'number'\.$/,
    /^sample-\d+\/src\/Quote\.mana\(21,23\): error TS2741: Property 'amount' is missing in type '\{ description: string; \}' but required in type 'Line'\.$/,
  ];
  const shown = problems.map((problem) => formatProblem(problem, scratch));

  assert.ok(deliberate.every((pattern) => shown.some((line) => pattern.test(line))), shown.join("\n"));
  assert.deepEqual(shown.filter((line) => !deliberate.some((pattern) => pattern.test(line))), []);
});
