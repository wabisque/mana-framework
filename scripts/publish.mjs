#!/usr/bin/env node
// Publishes every package (M7), for CI once a release's tag has passed its tests: in the order the root's
// `workspaces` lists them, which is the order they depend on each other, so no package reaches npm before
// what it needs. One that npm already has at its version is skipped, so a release that stopped halfway
// (a network failure, an expired token) finishes when it's run again. Private ones (the test helpers)
// never go. `--dry-run` packs each one and sends nothing.
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import process from "node:process";

const dry = process.argv.includes("--dry-run");
const root = process.cwd();
const npm = (...args) => spawnSync("npm", args, { cwd: root, encoding: "utf8", shell: process.platform == "win32" });
const { workspaces } = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));

for(const folder of workspaces) {
  const { name, version, private: hidden } = JSON.parse(readFileSync(join(root, folder, "package.json"), "utf8"));

  if(hidden)
    continue;

  // npm answers E404 for a version it hasn't got (or a package it can't show this token).
  const view = npm("view", `${name}@${version}`, "version", "--json");

  if(view.status == 0 && view.stdout.includes(`"${version}"`)) {
    console.log(`publish: ${name}@${version} is on npm already, skipped`);
    continue;
  }

  if(view.status != 0 && !/E404|404 Not Found/.test(view.stderr)) {
    console.error(`publish: couldn't ask npm about ${name}@${version}:\n${view.stderr.trim()}`);
    process.exit(1);
  }

  const published = spawnSync("npm", ["publish", "--workspace", name, ...dry ? ["--dry-run"] : []], { cwd: root, stdio: "inherit", shell: process.platform == "win32" });

  if(published.status != 0) {
    console.error(`publish: ${name}@${version} failed; run this again to publish it and the rest.`);
    process.exit(1);
  }

  console.log(`publish: ${name}@${version} ${dry ? "packed (dry run)" : "published"}`);
}
