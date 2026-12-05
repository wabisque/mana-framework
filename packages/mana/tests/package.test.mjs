// What @mana-js/mana is (M1-M4): the packages below it together, the compiler and the Vite plugin beside
// its root rather than in it, and `mana-tsc`, all the same code as the packages they come from.
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { check } from "@mana-js/testing/check";

const root = await import("@mana-js/mana");
const parts = await Promise.all(["reactivity", "parser", "runtime", "router", "store", "events"].map(name => import(`@mana-js/${name}`)));
const own = Object.keys(root).sort();
const theirs = [...new Set(parts.flatMap(part => Object.keys(part)))].sort();
check("the root: everything its packages export, and nothing else", own.join() == theirs.join(), `${own.length} against ${theirs.length}`);
check("…each the package's own, not a copy", parts.every(part => Object.entries(part).every(([name, value]) => root[name] === value)));
check("…the 108 names from before the split, with renderToString() (M14), useAttrs() and useSlots() (F11), useModel() and WritableComputed (F14)", own.length == 113 && ["renderToString", "useAttrs", "useSlots", "useModel", "WritableComputed"].every(name => own.includes(name)), String(own.length));

const compiler = await import("@mana-js/compiler"), vite = await import("@mana-js/compiler/vite");
const viaMana = await import("@mana-js/mana/compiler"), viteViaMana = await import("@mana-js/mana/vite");
check("the compiler is at @mana-js/mana/compiler, not in the root, which a browser loads", typeof viaMana.compile == "function" && !("compile" in root) && !("CompileError" in root));
check("…@mana-js/compiler's, as are the Vite plugin at /vite", Object.keys(compiler).every(name => viaMana[name] === compiler[name]) && viteViaMana.mana === vite.mana);

const command = fileURLToPath(new URL("../build/bin/mana-tsc.js", import.meta.url));
const result = spawnSync(process.execPath, [command, "-p"], { encoding: "utf8" });
check("mana-tsc: the compiler's command, run through the package's own", result.status == 2 && result.stderr == "mana-tsc: -p needs the path of a tsconfig.json.\n", result.stderr);
