#!/usr/bin/env node
// Cuts a release (M7): `npm run release -- 0.2.0` sets every package's version, and their dependencies on
// each other, to 0.2.0, links the changelog's entry for it, commits, and tags the commit `v0.2.0`, for
// `git push --follow-tags` to publish. `npm version` can't: it leaves the packages' dependencies on each
// other at the old version. `--dry-run` says what it would do and changes nothing.
//
// It stops, having changed nothing, if it isn't on `main` (CI publishes a tag only if its commit is on `main`; `--allow-branch` skips the check, for a rehearsal), the version isn't one, the working tree isn't clean, the tag is
// already there, or CHANGELOG.md has no dated entry for the version (moving Unreleased's entries there is
// done by hand, so what's said about a release is written, not generated).
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import process from "node:process";

const args = process.argv.slice(2);
const dry = args.includes("--dry-run");
const version = args.find(arg => !arg.startsWith("--"));
const root = process.cwd();

const fail = message => {
  console.error(`release: ${message}`);
  process.exit(1);
};

const git = (...gitArgs) => {
  const result = spawnSync("git", gitArgs, { cwd: root, encoding: "utf8" });

  if(result.status != 0)
    fail(`git ${gitArgs.join(" ")} failed: ${result.stderr.trim()}`);

  return result.stdout;
};

if(!version || !/^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/.test(version))
  fail("give the version to release, as in `npm run release -- 0.2.0`.");

// CI publishes a tag only if its commit is on main, so a release is cut there (`--allow-branch` for a rehearsal on another branch, which CI will refuse to publish).
const branch = git("rev-parse", "--abbrev-ref", "HEAD").trim();

if(branch != "main" && !args.includes("--allow-branch"))
  fail(`releases are cut on main, and this is ${branch}: merge it into main (a pull request, which CI tests) and release from there.`);

if(git("status", "--porcelain").trim())
  fail("the working tree has changes; commit or stash them first.");

if(git("tag", "--list", `v${version}`).trim())
  fail(`the tag v${version} is already there.`);

const changelog = readFileSync(join(root, "CHANGELOG.md"), "utf8");
const escaped = version.replaceAll(".", "\\.");

if(!new RegExp(`^## \\[${escaped}\\] - \\d{4}-\\d{2}-\\d{2}$`, "m").test(changelog))
  fail(`CHANGELOG.md has no entry headed "## [${version}] - YYYY-MM-DD"; move Unreleased's entries there first.`);

// Every manifest: the root's and its workspaces', in the order the root lists them.
const read = path => JSON.parse(readFileSync(join(root, path), "utf8"));
const rootManifest = read("package.json");
const paths = ["package.json", ...rootManifest.workspaces.map(folder => `${folder}/package.json`)];
const manifests = paths.map(path => ({ path, json: read(path) }));
const names = new Set(manifests.map(({ json }) => json.name));
const previous = rootManifest.version;
const changed = [];

for(const { path, json } of manifests) {
  let edited = json.version != version;

  json.version = version;

  for(const field of ["dependencies", "devDependencies", "peerDependencies", "optionalDependencies"]) {
    for(const name of Object.keys(json[field] ?? {})) {
      if(names.has(name) && json[field][name] != version) {
        json[field][name] = version;
        edited = true;
      }
    }
  }

  if(edited)
    changed.push({ path, text: JSON.stringify(json, null, 2) + "\n" });
}

// The changelog's links: Unreleased compares from the new tag, and the new version gets its own.
let linked = changelog;
const unreleased = /^\[Unreleased\]: (.+)\/compare\/v[^.\s]+(?:\.[^.\s]+)*\.\.\.HEAD$/m.exec(changelog);

if(unreleased) {
  const base = unreleased[1];
  const own = new RegExp(`^\\[${escaped}\\]: `, "m").test(changelog) ? "" : `\n[${version}]: ${base}/compare/v${previous}...v${version}`;

  linked = changelog.replace(unreleased[0], `[Unreleased]: ${base}/compare/v${version}...HEAD${previous == version ? "" : own}`);
}

if(linked != changelog)
  changed.push({ path: "CHANGELOG.md", text: linked });

console.log(changed.length ? `release: ${dry ? "would change" : "changing"} ${changed.map(({ path }) => path).join(", ")}` : `release: every package is at ${version} already`);

if(dry) {
  console.log(`release: would ${changed.length ? `commit "Release ${version}" and ` : ""}tag it v${version}`);
  process.exit(0);
}

for(const { path, text } of changed)
  writeFileSync(join(root, path), text);

// The lockfile records each workspace's version, so it's brought up to date too; the packages are all
// here, so nothing is fetched for them.
if(changed.length && existsSync(join(root, "package-lock.json"))) {
  const npm = spawnSync("npm", ["install", "--package-lock-only", "--ignore-scripts", "--no-audit", "--no-fund"], { cwd: root, encoding: "utf8", shell: process.platform == "win32" });

  if(npm.status != 0) {
    git("checkout", "--", ".");
    fail(`couldn't update package-lock.json, so nothing was changed: ${npm.stderr.trim()}`);
  }

  changed.push({ path: "package-lock.json" });
}

if(changed.length) {
  git("add", ...changed.map(({ path }) => path));
  git("commit", "--quiet", "--message", `Release ${version}`);
}

git("tag", "--annotate", `v${version}`, "--message", `Release ${version}`);
console.log(`release: tagged v${version}. Push it with \`git push --follow-tags\`, and CI publishes it.`);
