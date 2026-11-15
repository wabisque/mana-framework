import { check } from "@mana-js/testing/check";
import { useDom } from "@mana-js/testing/dom";

const w = useDom('<main id="app"></main>');

const warnings = [], errors = []; console.warn = m => warnings.push(m); console.error = (m, e) => errors.push(`${m} ${e?.message ?? ""}`);
const { ScriptParser } = await import("@mana-js/parser"); const { Evaluator, Environment, createApp } = await import("@mana-js/runtime"); const { ref, reactive } = await import("@mana-js/reactivity");

const parse = (code, syntax = "body") => ScriptParser.exec(`"${code}"`, { start: 1, terminator: '"', syntax }).node;
const run = (code, bindings = {}) => Evaluator.exec(parse(code), new Environment(bindings));
const err = (code, bindings = {}) => { try { run(code, bindings); return "no error"; } catch(e) { return e.message; } };
const perr = (code, syntax = "body") => { try { parse(code, syntax); return "no error"; } catch(e) { return e.message; } };
const is = (label, code, expected, bindings) => { let got; try { got = run(code, bindings); } catch(e) { got = "threw: " + e.message; } check(`${label}: ${code}`, JSON.stringify(got) == JSON.stringify(expected), JSON.stringify(got)); };

// Declarations
is("object pattern", "const { a, b: c, 'd-e': f = 3, ...rest } = o; return [a, c, f, rest]", [1, 2, 3, { x: 9 }], { o: { a: 1, b: 2, x: 9 } });
is("array pattern with a hole, a default and a rest", "let [x, , y = 5, ...zs] = [1, 2, undefined, 4, 5]; return [x, y, zs]", [1, 5, [4, 5]]);
is("nested", "const { p: [first, { q }] } = o; return first + q", 3, { o: { p: [1, { q: 2 }] } });
is("a default is only evaluated when it's needed", "let calls = 0; const { a = calls++ } = { a: 1 }; const { b = calls++ } = {}; return [calls, b]", [1, 0]);
is("a default sees the names before it", "const { a, b = a * 2 } = { a: 3 }; return b", 6);
is("only undefined takes the default", "const [a = 1, b = 2] = [null]; return [a, b]", [null, 2]);
is("several declarators", "let [a] = [1], { b } = { b: 2 }, c = 3; return a + b + c", 6);
is("a trailing comma", "const [a, ,] = [1, 2]; const { b, } = { b: 2 }; return a + b", 3);
is("an array pattern takes any iterable", "const [first, ...others] = 'abc'; return [first, others]", ["a", ["b", "c"]]);
is("a let pattern can be reassigned", "let { a } = { a: 1 }; a = 2; return a", 2);
check("a const pattern can't", err("const { a } = { a: 1 }; a = 2").includes("constant"), err("const { a } = { a: 1 }; a = 2"));
check("a pattern needs a value", perr("let { a }").includes(`"let { a }" needs a value`), perr("let { a }"));
check("null can't be destructured", err("const { a } = null").includes("Can't destructure null"), err("const { a } = null"));
check("an array pattern needs something iterable", err("const [a] = 5").includes("isn't iterable"), err("const [a] = 5"));
check("a rest must be the last", perr("const [...a, b] = x").includes("must be the last") && perr("const { ...a, b } = x").includes("must be the last") && perr("const [...a,] = x").includes("must be the last"));
check("an object pattern's rest is a name", perr("const { ...{ a } } = x").includes("must be a name"), perr("const { ...{ a } } = x"));
check("a rest has no default", perr("const [...a = 1] = x").includes("can't have a default"), perr("const [...a = 1] = x"));
check("a string key needs a name after it", perr("const { 'a-b' } = x").startsWith("Unexpected"), perr("const { 'a-b' } = x"));
check("a key without a target", perr("const { a: } = x").includes("Expected a name"), perr("const { a: } = x"));
check("unclosed", perr("const { a = x").startsWith(`The "{" is never closed (line 1, column `), perr("const { a = x"));
check("the declarator's node", (d => d.target.type == "objectPattern" && d.target.properties[0].shorthand && !d.target.properties[1].shorthand && d.target.properties[1].value.type == "patternDefault" && d.target.rest.name == "r")(parse("const { a, b: c = 1, ...r } = o").declarators?.[0] ?? parse("const { a, b: c = 1, ...r } = o; 0").statements[0].declarators[0]));

// Parameters
is("patterns, defaults and a rest", "(({ id, name = 'none' }, n = 1, ...more) => [id, name, n, more])({ id: 7 }, undefined, 'x', 'y')", [7, "none", 1, ["x", "y"]]);
is("a function expression", "(function sum([a, b] = [1, 2]) { return a + b })()", 3);
is("a default sees the parameters before it", "((a, b = a + 1) => b)(1)", 2);
is("a rest alone", "((...all) => all.length)(1, 2, 3)", 3);
is("a pattern parameter in body code", "const f = ({ a }) => a; return f({ a: 4 })", 4);
is("a default holding an object and an arrow", "((o = { f: x => x * 2 }) => o.f(3))()", 6);
is("a default holding a conditional", "((a = t ? 1 : 2, b) => a + b)(undefined, 10)", 12, { t: false });
is("a single name still needs no brackets", "[1, 2].map(n => n * 10)", [10, 20]);
is("arguments as a list of patterns", "rows.map(({ id }, index) => id + index)", [1, 3], { rows: [{ id: 1 }, { id: 2 }] });
check("a rest parameter must be last", perr("(a, ...b, c) => 1", "expression").includes("must be the last"), perr("(a, ...b, c) => 1", "expression"));
check("no holes in parameters", perr("(a, , b) => 1", "expression").startsWith("Unexpected"), perr("(a, , b) => 1", "expression"));
check("the parameters' nodes", (f => f.parameters.length == 2 && f.parameters[0].type == "objectPattern" && f.parameters[1].type == "patternDefault" && f.rest.name == "c")(parse("({ a }, b = 1, ...c) => a", "expression")));

// m-for
const root = document.getElementById("app");
const rows = reactive([{ id: 1, name: "Ama", tags: ["a"] }, { id: 2, name: "Kofi", tags: [] }]);
const pairs = ref({ x: 1, y: 2 });
createApp({ setup: () => ({ rows, pairs }), template: `<div>
  <ul class="a"><li m-for="({ id, name }, i) in rows" :key="id">{{ i }}:{{ id }}:{{ name }}</li></ul>
  <ul class="b"><li m-for="{ name, tags: [first = '-'] } in rows" :key="name">{{ name }} {{ first }}</li></ul>
  <ul class="c"><li m-for="[key, value] of Object.entries(pairs)">{{ key }}={{ value }}</li></ul>
</div>` }).mount(root);
const text = selector => [...root.querySelectorAll(`${selector} li`)].map(li => li.textContent.trim()).join(" | ");
check("({ id, name }, i) in rows", text(".a") == "0:1:Ama | 1:2:Kofi", text(".a"));
check("a pattern without brackets, nested, with a default", text(".b") == "Ama a | Kofi -", text(".b"));
check("[key, value] of Object.entries(…)", text(".c") == "x=1 | y=2", text(".c"));
const firstLi = root.querySelector(".a li");
rows[0].name = "Abena";
check("a kept row's destructured name follows the row (taken afresh, like row.name)", text(".a") == "0:1:Abena | 1:2:Kofi" && root.querySelector(".a li") === firstLi, text(".a"));
rows.push({ id: 3, name: "Yaw", tags: ["z"] });
rows[1].tags.push("t");
check("rows added, and a nested array changing", text(".a").endsWith("2:3:Yaw") && text(".b") == "Abena a | Kofi t | Yaw z", text(".b"));
let threw = null;
try { createApp({ setup: () => ({}), template: `<i m-for="({ a }, { a }) in []"></i>` }).mount(document.body.appendChild(document.createElement("div"))); } catch(e) { threw = e.message; }
check("m-for names must differ across patterns", threw?.includes(`"a" is already a name in this m-for`), threw);
for(const [value, expected] of [["(a = 1) in list", "can't have defaults"], ["(...a) in list", "can't have a rest"], ["(a, b, c, d) in list", "at most three names"], ["() in list", "Expected a name"]]) {
  check(`m-for refuses ${value}`, perr(value, "iteration").includes(expected), perr(value, "iteration"));
}
const nulls = document.body.appendChild(document.createElement("div"));
createApp({ setup: () => ({ list: [null, { a: 2 }] }), template: `<p><b m-for="{ a } in list">{{ a }}</b></p>` }).mount(nulls);
check("a row whose value can't be destructured is reported; the others render", nulls.textContent.includes("2") && errors.some(e => e.includes("destructure null")), errors.join(" | "));
errors.length = 0;

check("no errors", !errors.length, errors.join(" | "));
check("no warnings", !warnings.length, warnings.join(" | "));
