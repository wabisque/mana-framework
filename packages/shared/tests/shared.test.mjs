// The helpers every package shares (M2), and the development/production switch at `./mode` (N4).
import { spawnSync } from "node:child_process";
import { check } from "@mana-js/testing/check";

const { escapeRegExp, isMember, regexGroup, setOf, unreachable } = await import("@mana-js/shared");

// ---------- Sets of names ----------
const colours = setOf(["red", "green"]);
check("setOf(): a set of its members", colours instanceof Set && [...colours].join() == "red,green");
check("isMember(): true for a member, false for anything else", isMember(colours, "red") && !isMember(colours, "blue") && !isMember(colours, ""));

// ---------- unreachable() ----------
let thrown = null;
try { unreachable("left"); } catch(error) { thrown = error; }
check("unreachable(): throws, naming the value it was given", thrown?.message == 'Unhandled value: "left"', thrown?.message);

// ---------- Regular expressions ----------
const match = "key=value".match(/(?<name>\w+)=(\w+)/);
check("regexGroup(): a group by its index or its name", regexGroup(match, 2) == "value" && regexGroup(match, "name") == "key");
thrown = null;
try { regexGroup("ab".match(/a(x)?b/), 1); } catch(error) { thrown = error; }
check("…and throws for one the match left out", thrown?.message == 'Capture group 1 is missing from "ab".', thrown?.message);
const special = "a.b*c+(d)[e]{f}|g^h$i?j\\k/l";
check("escapeRegExp(): text with every special character matches as it's written", new RegExp(`^${escapeRegExp(special)}$`).test(special) && !new RegExp(escapeRegExp("a.b")).test("axb"));
check("…as RegExp.escape() would, where Node has it", typeof RegExp.escape != "function" || new RegExp(RegExp.escape(special)).test(special));

// ---------- The mode ----------
const mode = (...conditions) => spawnSync(process.execPath, [...conditions, "--input-type=module", "--eval", 'const { DEVELOPMENT } = await import("@mana-js/shared/mode"); process.stdout.write(String(DEVELOPMENT));'], { cwd: import.meta.dirname, encoding: "utf8" });
check("./mode: development by default", mode().stdout == "true", mode().stderr);
check("…production under the `production` condition", mode("--conditions=production").stdout == "false", mode("--conditions=production").stderr);
