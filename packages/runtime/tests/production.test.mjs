// The production build (N4): under the `production` condition, `#mode` gives DEVELOPMENT = false, so Mana
// warns about nothing and installs no console tools, while an error from the app's own code is still
// reported. Without the condition, the default, everything warns as before.
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { check } from "@mana-js/testing/check";

const app = fileURLToPath(new URL("./fixtures/production/app.mjs", import.meta.url));
const run = (...conditions) => {
  const result = spawnSync(process.execPath, [...conditions, app], { encoding: "utf8" });

  return result.status == 0 ? JSON.parse(result.stdout) : { failed: result.stderr };
};

const production = run("--conditions=production");
check("production: no warnings, whatever the app gets wrong", production.warnings?.length === 0, JSON.stringify(production));
check("…no console tools (`__MANA__`)", production.tools === false);
check("…an error from the app's own handler still reported", production.errors?.some(error => error.includes("Couldn't run")), JSON.stringify(production.errors));
check("…and it still renders (both rows, despite the shared key)", production.rows == 2);

const development = run();
check("development, the default: the warnings (an unknown tag, an undefined name, a shared key, onMounted() outside setup())", ["isn't a registered component", "isn't defined", "keys must be unique", "onMounted() only works"].every(text => development.warnings?.some(warning => warning.includes(text))), JSON.stringify(development.warnings));
check("…and the console tools", development.tools === true);
