// Lets CI publish without a token: for each package, tells npm to trust this repository's workflow (`ci.yml`) as a publisher (OIDC, "trusted publishing"). Run it once, from a terminal where you're
// logged in to npm (`npm login`); npm asks for your two-factor code. `node scripts/trust.mjs` says what it would do; `node scripts/trust.mjs --apply` does it, and `--list` shows what's trusted.
// A package that already trusts the workflow is left as it is. The repository is the one the packages' `repository.url` names, which has to be the one GitHub knows.
import { spawnSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

const root = new URL("..", import.meta.url).pathname;
const apply = process.argv.includes("--apply");
const list = process.argv.includes("--list");
const packages = readdirSync(join(root, "packages")).flatMap(folder => {
  const file = join(root, "packages", folder, "package.json");

  return existsSync(file) ? [JSON.parse(readFileSync(file, "utf8"))] : [];
}).filter(json => !json.private);
const repository = String(packages[0]?.repository?.url ?? "").match(/github\.com[/:]([^/]+\/[^/.]+)/)?.[1];

if(!repository) {
  console.error("trust: the packages' repository.url isn't a GitHub repository.");
  process.exit(1);
}

for(const { name } of packages) {
  const args = list ? ["trust", "list", name] : ["trust", "github", name, "--repo", repository, "--file", "ci.yml", "--allow-publish", "--yes"];

  console.log(`${apply || list ? "" : "would run: "}npm ${args.join(" ")}`);

  if(apply || list) {
    const result = spawnSync("npm", args, { stdio: "inherit", shell: process.platform == "win32" });

    if(result.status != 0 && !list)
      console.error(`trust: ${name} failed (it may trust the workflow already); go on.`);
  }
}
