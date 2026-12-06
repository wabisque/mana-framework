import { check } from "@mana-js/testing/check";
import { useDom } from "@mana-js/testing/dom";

const w = useDom('<main id="app"></main>');

const warnings = [], errors = []; console.warn = m => warnings.push(m); console.error = (m, e) => errors.push(`${m} ${e?.message ?? ""}`);
const { ScriptParser } = await import("@mana-js/parser"); const { Evaluator, Environment, createApp } = await import("@mana-js/runtime"); const { ref, reactive, effect } = await import("@mana-js/reactivity");

const parse = code => ScriptParser.exec(`"${code}"`, { start: 1, terminator: '"' }).node;
const err = code => { try { parse(code); return "ok"; } catch(e) { return e.message; } };
const user = ref(null), rows = reactive({ list: ["a", "b"] }), key = ref("name"), calls = [];
const env = new Environment({ user, rows, key, i: 1, obj: { name: "N", nested: { deep: 1 }, list: [10, 20, 30], greet() { return "hi " + this.name; }, nothing: null }, log(x) { calls.push(x); return x; }, sym: Symbol.iterator });
const run = code => Evaluator.exec(parse(code), env);
const throws = code => { try { run(code); return "no error"; } catch(e) { return e.message; } };
const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
// arrays
check("[] is an empty array", eq(run("[]"), []));
check("[1, 'a', obj.name, [2]]", eq(run("[1, 'a', obj.name, [2]]"), [1, "a", "N", [2]]));
check("trailing comma", eq(run("[1, 2,]"), [1, 2]));
check("holes aren't supported", err("[1, , 2]").includes("Empty array slots"), err("[1, , 2]"));
check("[,] neither", err("[,]").includes("Empty array slots"));
check("unclosed [", err("[1, 2") == `The "[" is never closed (line 1, column 2).`, err("[1, 2"));
check("an array in an object and a call", eq(run("{ a: [1, 2] }"), { a: [1, 2] }) && run("log([3])")[0] === 3);
check("array methods work", run("[1, 2, 3].length") === 3 && run("[3, 1].includes(1)") === true);
// computed members
check("obj['name']", run("obj['name']") === "N");
check("obj.list[i]", run("obj.list[i]") === 20);
check("obj.list[i + 1]", run("obj.list[i + 1]") === 30);
check("obj[key]", run("obj[key]") === "N");
check("[1, 2][0]", run("[1, 2][0]") === 1);
check("a symbol key", typeof run("obj.list[sym]") === "function");
check("computed then named, then a call keeps this", run("obj['greet']()") === "hi N");
check("reading [x] of null throws with the key", throws("obj.nothing[0]").includes(`Can't read "0" of null`), throws("obj.nothing[0]"));
check("unexpected ]", err("a]").startsWith("Unexpected"));
check("[] needs an expression inside after a value", err("a[]").includes("Expected an expression"), err("a[]"));
// optional chaining
check("user?.name is undefined for null", run("user?.name") === undefined);
check("the rest of the chain is skipped: user?.profile.name", run("user?.profile.name") === undefined);
{ const before = calls.length; check("…and calls in it aren't evaluated: user?.a.b(log(1))", run("user?.a.b(log(1))") === undefined && calls.length == before, calls.join()); }
check("user?.[key]", run("user?.[key]") === undefined);
check("obj.nothing?.()", run("obj.nothing?.()") === undefined);
check("obj.greet?.() calls with this", run("obj.greet?.()") === "hi N");
check("obj?.nested.deep reads through", run("obj?.nested.deep") === 1);
check("brackets end the chain: (user?.a).b throws", throws("(user?.a).b").includes(`Can't read "b" of undefined`), throws("(user?.a).b"));
check("?? after a chain", run("user?.name ?? 'guest'") === "guest");
check("a ?.5 : b is still a conditional", run("i ?.5 : 2") === 0.5);
check("can't assign to an optional chain", err("user?.name = 1").includes("Can't assign to an optional chain"), err("user?.name = 1"));
check("?. needs something after it", err("user?.").includes("Expected a property name"), err("user?."));
user.value = { name: "Kofi", profile: { name: "K" } };
check("with a value, the chain reads on", run("user?.name") === "Kofi" && run("user?.profile.name") === "K" && run("user?.[key]") === "Kofi");
// assignment and tracking
run("rows.list[0] = 'z'"); check("assigning to a computed member", rows.list[0] === "z");
{ let seen; const form = reactive({ name: "a" }); effect(() => { seen = Evaluator.exec(parse("form[key]"), new Environment({ form, key })); }); form.name = "b"; check("a computed read through a reactive object is tracked", seen == "b", seen);
  form.email = "e"; key.value = "email"; check("…and so is the key", seen == "e", seen); key.value = "name"; }
{ let runs = 0; const u = ref(null), n = ref(1); effect(() => { runs++; Evaluator.exec(parse("u?.[n]"), new Environment({ u, n })); });
  n.value = 2; check("a skipped chain doesn't track what it skipped", runs == 1, `runs ${runs}`); }
// templates
{ const tags = ref(["x", "y"]), active = ref(true), profile = ref(null), name = ref("");
  const C = { setup() { return { tags, active, profile, name }; }, template: `<p :class="['tag', { on: active }]">{{ tags[0] }}|{{ profile?.city ?? 'nowhere' }}</p><input m-model="tags[1]">` };
  const a = createApp(C); a.mount("#app"); const p = document.querySelector("#app p"), input = document.querySelector("#app input");
  check("an array :class and computed and optional reads in a template", p.className == "tag on" && p.textContent == "x|nowhere", p.outerHTML);
  profile.value = { city: "Accra" }; check("and they update", p.textContent == "x|Accra");
  check("m-model on a computed member shows it", input.value == "y");
  input.value = "w"; input.dispatchEvent(new w.Event("input")); check("…and writes a new value into the array (reactive arrays come with R7)", tags.value[1] === "w");
  a.unmount(); }
