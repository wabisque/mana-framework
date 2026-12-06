/*
 * The packages (M1-M4) and what each may import. shared depends on nothing; reactivity and the parser on
 * shared; the runtime (core and the renderer) on those three; the router, the store and events on the
 * runtime and what's below it; the compiler on the parser and shared; mana on them all. Each package
 * imports another only by its name and only through what that one exports, declares every package it
 * imports (and none it doesn't), and they all share one version.
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { check } from "@mana-js/testing/check";

const packages = fileURLToPath(new URL("../../", import.meta.url));

const ALLOWED = {
  shared: [],
  reactivity: ["shared"],
  parser: ["shared"],
  runtime: ["shared", "reactivity", "parser"],
  router: ["shared", "reactivity", "parser", "runtime"],
  store: ["shared", "reactivity", "parser", "runtime"],
  events: ["shared", "reactivity", "parser", "runtime"],
  compiler: ["shared", "parser"],
  mana: ["shared", "reactivity", "parser", "runtime", "router", "store", "events", "compiler"],
};

const manifests = Object.fromEntries(readdirSync(packages).sort().map(name => [name, JSON.parse(readFileSync(join(packages, name, "package.json"), "utf8"))]));

check("the packages are the ones planned", Object.keys(manifests).join() == Object.keys(ALLOWED).sort().join(), Object.keys(manifests).join());

const filesOf = (folder, found = []) => {
  for(const name of readdirSync(folder)) {
    const path = join(folder, name);

    if(statSync(path).isDirectory())
      filesOf(path, found);
    else if(name.endsWith(".ts"))
      found.push(path);
  }

  return found;
};

// Whether a subpath (`.`, `./internal/tracking`) or an alias (`#core`) is in an exports or imports map.
const matches = (map, key) => Object.entries(map ?? {}).some(([pattern, target]) => {
  if(target === null)
    return false;

  const star = pattern.indexOf("*");

  return star < 0 ? pattern == key : key.startsWith(pattern.slice(0, star)) && key.endsWith(pattern.slice(star + 1)) && key.length >= pattern.length - 1;
});

const SPECIFIER = /^\s*(?:import|export)(?:\s+type)?\s[^;]*?from\s+"([^"]+)";|^\s*import\s+"([^"]+)";/gms;

const undeclared = [], unlayered = [], unexported = [], unaliased = [], relatives = [], unused = [];

for(const [name, manifest] of Object.entries(manifests)) {
  const declared = Object.keys(manifest.dependencies ?? {});
  const peers = Object.keys(manifest.peerDependencies ?? {});
  const used = new Set();

  for(const file of filesOf(join(packages, name, "src"))) {
    const where = relative(packages, file);

    for(const match of readFileSync(file, "utf8").matchAll(SPECIFIER)) {
      const specifier = match[1] ?? match[2];

      if(specifier.startsWith("#")) {
        if(!matches(manifest.imports, specifier))
          unaliased.push(`${where}: ${specifier}`);
      } else if(specifier.startsWith(".")) {
        relatives.push(`${where}: ${specifier}`);
      } else if(specifier.startsWith("@mana-js/")) {
        const [, other, ...rest] = specifier.split("/");
        const subpath = rest.length ? `./${rest.join("/")}` : ".";

        used.add(`@mana-js/${other}`);

        if(!declared.includes(`@mana-js/${other}`))
          undeclared.push(`${where}: ${specifier}`);

        if(!ALLOWED[name].includes(other))
          unlayered.push(`${where}: ${specifier}`);

        if(!matches(manifests[other]?.exports, subpath))
          unexported.push(`${where}: ${specifier}`);
      } else if(!specifier.startsWith("node:")) {
        const external = specifier.startsWith("@") ? specifier.split("/").slice(0, 2).join("/") : specifier.split("/")[0];

        if(!declared.includes(external) && !peers.includes(external))
          undeclared.push(`${where}: ${specifier}`);
      }
    }
  }

  for(const dependency of declared)
    if(!used.has(dependency))
      unused.push(`${name}: ${dependency}`);
}

check("each package declares what it imports", undeclared.length == 0, undeclared.join("\n"));
check("…and imports only the packages below it", unlayered.length == 0, unlayered.join("\n"));
check("…only through what they export", unexported.length == 0, unexported.join("\n"));
check("…and declares none it doesn't import", unused.length == 0, unused.join("\n"));
check("its own files by its aliases (`#core`), which its imports map has", unaliased.length == 0, unaliased.join("\n"));
check("no relative imports, which could reach into another package", relatives.length == 0, relatives.join("\n"));

const repository = fileURLToPath(new URL("../../../", import.meta.url));
const others = ["package.json", "testing/package.json"].map(path => JSON.parse(readFileSync(join(repository, path), "utf8")));
const versions = new Set([...Object.values(manifests), ...others].map(manifest => manifest.version));
const pinned = Object.values(manifests).flatMap(manifest => Object.entries(manifest.dependencies ?? {}).filter(([dependency, version]) => dependency.startsWith("@mana-js/") && !versions.has(version)).map(([dependency, version]) => `${manifest.name}: ${dependency}@${version}`));
check("one version for them all, the root and the test helpers too, which each depends on (M7)", versions.size == 1 && pinned.length == 0, [...versions, ...pinned].join(", "));
