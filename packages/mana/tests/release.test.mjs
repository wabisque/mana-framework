// `npm run release` (M7), on a repository of its own: two packages, one depending on the other, and a
// changelog. What it refuses, what it changes, and the commit and tag it leaves.
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after } from "node:test";
import { fileURLToPath } from "node:url";
import { check } from "@mana-js/testing/check";

const script = fileURLToPath(new URL("../../../scripts/release.mjs", import.meta.url));
const folder = mkdtempSync(join(tmpdir(), "mana-release-"));
after(() => rmSync(folder, { recursive: true, force: true }));

const write = (path, value) => {
  mkdirSync(join(folder, path, ".."), { recursive: true });
  writeFileSync(join(folder, path), typeof value == "string" ? value : JSON.stringify(value, null, 2) + "\n");
};
const read = path => readFileSync(join(folder, path), "utf8");
const git = (...args) => spawnSync("git", args, { cwd: folder, encoding: "utf8" });
const release = (...args) => spawnSync(process.execPath, [script, ...args], { cwd: folder, encoding: "utf8" });

const CHANGELOG = "# Changelog\n\n## [Unreleased]\n\n## [0.1.0] - 2026-11-20\n\nThe first.\n\n[Unreleased]: https://example.test/repo/compare/v0.1.0...HEAD\n[0.1.0]: https://example.test/repo/tree/v0.1.0\n";

write("package.json", { name: "root", version: "0.1.0", private: true, workspaces: ["packages/a", "packages/b"] });
write("packages/a/package.json", { name: "@x/a", version: "0.1.0" });
write("packages/b/package.json", { name: "@x/b", version: "0.1.0", dependencies: { "@x/a": "0.1.0", other: "^1.0.0" }, devDependencies: { "@x/a": "0.1.0" } });
write("CHANGELOG.md", CHANGELOG);
git("init", "--quiet", "--initial-branch=main"); git("config", "user.email", "test@example.test"); git("config", "user.name", "Test"); git("config", "tag.gpgSign", "false"); git("config", "commit.gpgSign", "false");
git("add", "--all"); git("commit", "--quiet", "--message", "Start");

// ---------- What it refuses ----------
git("checkout", "--quiet", "-b", "staging");
let result = release("0.2.0");
check("off main: it says releases are cut there, and changes nothing", result.status == 1 && result.stderr.includes("releases are cut on main, and this is staging") && git("status", "--porcelain").stdout == "", result.stderr);
git("checkout", "--quiet", "main");
result = release();
check("no version: it says how to give one", result.status == 1 && result.stderr.includes("npm run release -- 0.2.0"), result.stderr);
result = release("two");
check("…nor one that isn't a version", result.status == 1);
result = release("0.2.0");
check("no dated changelog entry for it: it says so", result.status == 1 && result.stderr.includes('"## [0.2.0] - YYYY-MM-DD"'), result.stderr);
write("CHANGELOG.md", CHANGELOG.replace("## [Unreleased]\n", "## [Unreleased]\n\n## [0.2.0] - 2026-12-01\n\n- More.\n"));
result = release("0.2.0");
check("uncommitted changes: it stops", result.status == 1 && result.stderr.includes("working tree has changes"), result.stderr);
git("commit", "--quiet", "--all", "--message", "Changelog");
check("…and none of those changed anything", git("log", "--format=%s").stdout == "Changelog\nStart\n" && JSON.parse(read("packages/b/package.json")).version == "0.1.0" && !git("tag").stdout);

// ---------- A dry run ----------
result = release("0.2.0", "--dry-run");
check("--dry-run: what it would change, commit and tag", result.status == 0 && result.stdout.includes("would change package.json, packages/a/package.json, packages/b/package.json, CHANGELOG.md") && result.stdout.includes('would commit "Release 0.2.0" and tag it v0.2.0'), result.stdout + result.stderr);
check("…changing nothing", !git("status", "--porcelain").stdout && !git("tag").stdout);

// ---------- A release ----------
result = release("0.2.0");
const b = JSON.parse(read("packages/b/package.json"));
check("every package at the version, the root too", result.status == 0 && [read("package.json"), read("packages/a/package.json")].every(text => JSON.parse(text).version == "0.2.0") && b.version == "0.2.0", result.stderr);
check("…and their dependencies on each other, wherever they are; others as they were", b.dependencies["@x/a"] == "0.2.0" && b.devDependencies["@x/a"] == "0.2.0" && b.dependencies.other == "^1.0.0");
check("the changelog's links: Unreleased from the new tag, and the version's own", read("CHANGELOG.md").endsWith("[Unreleased]: https://example.test/repo/compare/v0.2.0...HEAD\n[0.2.0]: https://example.test/repo/compare/v0.1.0...v0.2.0\n[0.1.0]: https://example.test/repo/tree/v0.1.0\n"), read("CHANGELOG.md"));
check("one commit, everything in it, and an annotated tag on it (which --follow-tags pushes)", git("log", "-1", "--format=%s").stdout == "Release 0.2.0\n" && !git("status", "--porcelain").stdout && git("cat-file", "-t", "v0.2.0").stdout == "tag\n" && git("rev-parse", "v0.2.0^{commit}").stdout == git("rev-parse", "HEAD").stdout);
result = release("0.2.0");
check("the same version again: the tag is there, so it stops", result.status == 1 && result.stderr.includes("v0.2.0 is already there"), result.stderr);

// ---------- A version that's already set ----------
git("tag", "--delete", "v0.2.0");
result = release("0.2.0");
check("every package at it already (0.1.0, the first release): no commit, only the tag", result.status == 0 && result.stdout.includes("every package is at 0.2.0 already") && git("log", "-1", "--format=%s").stdout == "Release 0.2.0\n" && git("tag").stdout == "v0.2.0\n", result.stdout + result.stderr);
