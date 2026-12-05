// What npm would publish of each package (M1-M7), as `npm pack` sees it after a build: its README, its
// compiled code with its types and their sources, and nothing else — no suites, no TypeScript build
// state. @mana-js/mana has the single files too, and the command; the test helpers aren't published.
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { check } from "@mana-js/testing/check";

const repository = fileURLToPath(new URL("../../../", import.meta.url));
const packed = spawnSync("npm", ["pack", "--dry-run", "--json", "--workspaces"], { cwd: repository, encoding: "utf8", shell: process.platform == "win32" });
// `--workspaces --json` is a list of packages in some npm versions and an object of them by name in others.
const parsed = packed.status == 0 ? JSON.parse(packed.stdout) : [];
const packages = Array.isArray(parsed) ? parsed : Object.values(parsed);
const filesOf = name => packages.find(entry => entry.name == name)?.files.map(file => file.path) ?? [];
const NAMES = ["shared", "reactivity", "parser", "runtime", "router", "store", "events", "compiler", "mana"].map(name => `@mana-js/${name}`);

check("npm packs every package", packed.status == 0 && NAMES.every(name => filesOf(name).length), packed.stderr);

for(const name of NAMES) {
  const files = filesOf(name);
  const stray = files.filter(path => !/^(LICENSE|README\.md|package\.json|build\/.+\.(js|d\.ts|d\.ts\.map)|src\/.+\.ts|dist\/mana\.(esm|global)(\.prod)?\.js)$/.test(path));

  check(`${name}: its LICENSE, README, package.json, build/index.js and its types`, ["LICENSE", "README.md", "package.json", "build/index.js", "build/index.d.ts"].every(path => files.includes(path)));
  check(`…and nothing but its build, its sources and (for mana) dist/`, stray.length == 0, stray.join(", "));
}

check("@mana-js/mana: the four single files and mana-tsc", ["dist/mana.esm.js", "dist/mana.esm.prod.js", "dist/mana.global.js", "dist/mana.global.prod.js", "build/bin/mana-tsc.js", "build/utilities/client.d.ts"].every(path => filesOf("@mana-js/mana").includes(path)));
check("@mana-js/compiler: mana-tsc and the Vite plugin", ["build/bin/mana-tsc.js", "build/utilities/vite.js"].every(path => filesOf("@mana-js/compiler").includes(path)));
check("@mana-js/shared: both builds' modes", ["build/mode/development.js", "build/mode/production.js"].every(path => filesOf("@mana-js/shared").includes(path)));
