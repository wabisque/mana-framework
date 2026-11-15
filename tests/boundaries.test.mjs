/*
 * The packages Mana is becoming (M1, M2), checked on its imports until they're packages of their own: each
 * file belongs to one, and may import only from its own and those below it. shared depends on nothing;
 * reactivity and the parser on shared; the runtime (core and the renderer) on those three; the router,
 * the store and events on the runtime; the compiler on the parser. `#mode` is everyone's, and the root
 * (`index.ts` and `utilities/`) re-exports them all.
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { check } from "./support/check.mjs";

const root = fileURLToPath(new URL("../src/", import.meta.url));

const PACKAGES = {
  shared: ["internal/shared", "internal/regex"],
  reactivity: ["reactivity", "internal/tracking", "internal/reactive", "internal/reactivity"],
  parser: ["parser", "internal/script", "internal/html", "internal/element", "internal/file", "internal/source", "internal/directive"],
  runtime: ["core", "renderer", "internal/core", "internal/component", "internal/prop", "internal/attribute", "internal/control", "internal/evaluation", "internal/event", "internal/injection", "internal/lifecycle", "internal/debug", "internal/keep-alive", "internal/list", "internal/template-ref", "internal/directive-behaviour"],
  router: ["router", "internal/router"],
  store: ["store", "internal/store", "internal/persistence"],
  events: ["event", "internal/events"],
  compiler: ["compiler", "internal/compiler", "internal/style", "internal/vite", "internal/typecheck", "bin"],
  mode: ["mode"],
  mana: ["index", "utilities"],
};

const ALLOWED = {
  shared: [],
  reactivity: ["shared"],
  parser: ["shared"],
  runtime: ["shared", "reactivity", "parser"],
  router: ["shared", "reactivity", "runtime"],
  store: ["shared", "reactivity", "runtime"],
  events: ["shared", "reactivity", "runtime"],
  compiler: ["shared", "parser"],
  mode: [],
  mana: Object.keys(PACKAGES),
};

// A file's place: `internal/router` for src/internal/router.ts, `router` for anything in src/router/.
const place = file => {
  const [folder, name] = relative(root, file).replace(/\.ts$/, "").split("/");

  return folder == "internal" ? `internal/${name}` : name ? folder : "index";
};

// What an import names: `#parser/ScriptStage` is in `parser`, `#internal/router` is itself, `#!` the root.
const target = specifier => {
  if(specifier == "#!")
    return "index";

  const match = /^#([^/]+)(?:\/(.+))?$/.exec(specifier);

  return !match ? null : match[1] == "internal" ? `internal/${match[2]}` : match[1];
};

const packageOf = node => Object.keys(PACKAGES).find(name => PACKAGES[name].includes(node)) ?? null;

const files = [];
const walk = folder => {
  for(const name of readdirSync(folder)) {
    const path = join(folder, name);

    if(statSync(path).isDirectory())
      walk(path);
    else if(name.endsWith(".ts"))
      files.push(path);
  }
};

walk(root);

const unplaced = files.map(place).filter(node => !packageOf(node));
check("every file belongs to a package", unplaced.length == 0, [...new Set(unplaced)].join(", "));

const crossings = [];

for(const file of files) {
  const from = packageOf(place(file));

  for(const match of readFileSync(file, "utf8").matchAll(/^(?:import|export)(?:\s+type)?\s[^;]*?from\s+"([^"]+)";/gms)) {
    const node = target(match[1]);
    const to = node && packageOf(node);

    if(from && to && to != from && to != "mode" && !ALLOWED[from].includes(to))
      crossings.push(`${relative(root, file)} (${from}) imports ${match[1]} (${to})`);
  }
}

check("no package imports one it mustn't", crossings.length == 0, crossings.join("\n"));

const rooted = files.filter(file => packageOf(place(file)) != "mana" && /from\s+"#!"/.test(readFileSync(file, "utf8")));
check("only the root imports from the root (#!)", rooted.length == 0, rooted.map(file => relative(root, file)).join(", "));
