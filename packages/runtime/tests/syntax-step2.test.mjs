import { check } from "@mana-js/testing/check";
import { useDom } from "@mana-js/testing/dom";

const w = useDom('<main id="app"></main>');

const warnings = [], errors = []; console.warn = m => warnings.push(m); console.error = (m, e) => errors.push(`${m} ${e?.message ?? ""}`);
const { ScriptParser } = await import("@mana-js/parser"); const { Evaluator, Environment, createApp } = await import("@mana-js/runtime"); const { ref, reactive } = await import("@mana-js/reactivity");

const parse = (code, syntax = "body") => ScriptParser.exec(`"${code}"`, { start: 1, terminator: '"', syntax }).node;
const run = (code, bindings = {}) => Evaluator.exec(parse(code), new Environment(bindings));
const err = (code, bindings = {}) => { try { run(code, bindings); return "no error"; } catch(e) { return e.message; } };
const same = (a, b) => JSON.stringify(a, (k, v) => typeof v == "bigint" ? `${v}n` : v) == JSON.stringify(b, (k, v) => typeof v == "bigint" ? `${v}n` : v);
const is = (label, code, expected, bindings) => { let got; try { got = run(code, bindings); } catch(e) { got = "threw: " + e.message; } check(`${label}: ${code}`, same(got, expected), JSON.stringify(got, (k, v) => typeof v == "bigint" ? `${v}n` : v)); };

// Template literals
is("template", "`a${1 + 2}b`", "a3b");
is("template", "`${a}${b}`", "12", { a: 1, b: 2 });
is("template, nested", "`x${ `y${n}` }z`", "xy5z", { n: 5 });
is("template, an object and a brace in a string inside", "`${ { a: 1 }.a }${ '}' }`", "1}");
is("template, escapes", "`\\`q\\` \\${n} \\u0041`", "`q` ${n} A", { n: 1 });
is("template, no expressions", "`plain`", "plain");
is("template, values as JavaScript writes them", "`${null} ${undefined} ${[1, 2]} ${o}`", "null undefined 1,2 [object Object]", { o: {} });
is("template, as a call's argument and a member's object", "String(`${n}`.length + `ab`.length)", "3", { n: 7 });
check("template: a Symbol throws, as in JavaScript", err("`${Symbol()}`").includes("Symbol"), err("`${Symbol()}`"));
check("template: an empty ${} is an error", err("`a${}`").includes("Expected an expression"), err("`a${}`"));
check("template: unclosed", err("`abc").includes("Unclosed template literal"), err("`abc"));
check("template: tagged templates aren't supported", err("f`x`").startsWith("Unexpected"), err("f`x`"));
check("template: its node", (n => n.type == "template" && n.quasis.join("|") == "a|b|" && n.expressions.length == 2)(parse("`a${x}b${y}`", "expression")));

// ++ and --
is("++/--", "let i = 1; const a = i++; const b = ++i; return [a, b, i]", [1, 3, 3]);
is("++/--", "let i = 5; i--; --i; return i", 3);
is("++ on a member gives the old value", "return [o.n++, o.n]", [1, 2], { o: { n: 1 } });
let keyCalls = 0;
is("++ on a computed member evaluates its object and key once", "++o[k()]; return o.x", 11, { o: { x: 10 }, k: () => (keyCalls++, "x") });
check("…the key function ran once", keyCalls == 1, String(keyCalls));
is("++ on a BigInt", "let b = 1n; b++; return b", 2n);
is("++ on a numeric string makes a number", "let s = '5'; s++; return s", 6);
is("postfix binds tighter than a prefix", "let a = 2; return [-a++, a]", [-2, 3]);
is("prefix before **", "let a = 2; return ++a ** 2", 9);
is("a+++b is (a++) + b", "let a = 1, b = 10; return [a+++b, a]", [11, 2]);
check("++ needs something to assign to", err("1++").includes(`Can't increment "1"`), err("1++"));
check("-- on a call", err("--f()").includes(`Can't decrement "f()"`), err("--f()"));
check("++ on an optional chain", err("a?.b++").includes("optional chain"), err("a?.b++"));
check("++ twice", err("a++ ++").startsWith("Can't increment"), err("a++ ++"));
check("++ on a const", err("const c = 1; c++").length > 0 && err("const c = 1; c++") != "no error", err("const c = 1; c++"));

// new
is("new", "new Date(0).getTime()", 0);
is("new without arguments", "(new Date).getTime() > 0", true);
is("new without arguments, then an operator", "typeof (new Date - 0)", "number");
check("…which ends the new: (new Date) - 0", (n => n.type == "binary" && n.left.type == "new" && n.left.source == "new Date")(parse("new Date - 0", "expression")));
is("new, then a member of the result", "new Map([[1, 'a']]).get(1)", "a");
is("new on a member chain", "new ns.Box(3).v", 3, { ns: { Box: class { constructor(v) { this.v = v; } } } });
is("new on a bracketed callee", "new (pick())('x').v", "x", { pick: () => class { constructor(v) { this.v = v; } } });
is("new new", "new new Factory()().made", true, { Factory: function() { return class { constructor() { this.made = true; } }; } });
is("new with spread arguments", "new Date(...[2020, 0, 15]).getDate()", 15);
is("new in a conditional and an assignment", "let d; d = flag ? new Set([1, 2]) : null; return d.size + new Set([1]).size", 3, { flag: true });
check("new on something that isn't a constructor", err("new x", { x: 5 }).includes(`x isn't a constructor`), err("new x", { x: 5 }));
check("new with an optional chain", err("new a?.B()").includes("optional chain"), err("new a?.B()"));
check("new -A", err("new -A").startsWith("Unexpected"), err("new -A"));
check("new on its own", err("new").includes("Expected an expression"), err("new"));
check("its node", (n => n.type == "member" && n.object.type == "new" && n.object.callee.source == "a.B" && n.object.arguments.length == 1)(parse("new a.B(c).d", "expression")));

// Spread
is("spread in an array", "[...a, 3]", [1, 2, 3], { a: [1, 2] });
is("spread a string, a Set", "[...'ab', ...new Set([1, 1, 2])]", ["a", "b", 1, 2]);
is("spread in a call", "Math.max(...a, 0)", 9, { a: [4, 9] });
is("spread twice, and an argument count", "count(1, ...a, ...a)", 5, { a: [2, 3], count: (...args) => args.length });
let gCalls = 0;
is("a spread's value is evaluated once", "count(...g())", 2, { g: () => (gCalls++, [1, 2]), count: (...args) => args.length });
check("…once", gCalls == 1);
is("spread in an object, later keys win", "[{ ...o, b: 2 }, { b: 0, ...o }]", [{ a: 1, b: 2 }, { b: 1, a: 1 }], { o: { a: 1, b: 1 } });
is("spreading null into an object copies nothing", "({ ...null, ...undefined, a: 1 })", { a: 1 });
const sym = Symbol("s");
check("an object spread copies symbol keys, not inherited ones", (r => r[sym] == 1 && !("inherited" in r) && r.own == 2)(run("({ ...o })", { o: Object.assign(Object.create({ inherited: 1 }), { own: 2, [sym]: 1 }) })));
check("spreading something not iterable", err("[...n]", { n: 5 }).includes("n isn't iterable"), err("[...n]", { n: 5 }));
check("[...] needs a value", err("[...]").includes("Expected an expression"), err("[...]"));
check("f(...) needs a value", err("f(...)").includes("Expected an expression"), err("f(...)"));
check("{ ... } needs a value", err("({ ... })").includes("Expected an expression"), err("({ ... })"));
check("{ ...a: 1 } isn't valid", err("({ ...a: 1 })").startsWith("Unexpected"), err("({ ...a: 1 })"));
check("a spread on its own isn't valid", err("...a").startsWith("Unexpected"), err("...a"));
check("the spread node", (n => n.elements[1].type == "spread" && n.elements[1].source == "...b" && n.elements[1].argument.source == "b")(parse("[a, ...b]", "expression")));
check("`a ? .5 : b` still reads .5 as a number", run("a ? .5 : b", { a: true, b: 1 }) === 0.5);

// In templates, live
const root = document.getElementById("app");
const count = ref(1), list = reactive([1, 2]), name = ref("Ama");
createApp({ setup: () => ({ count, list, name }), template: `<button :title="\`Hi \${name}\`" @click="count++">{{ \`\${count} item\${count == 1 ? '' : 's'}\` }} · {{ [...list, ...[9]].length }}</button>` }).mount(root);
const button = root.querySelector("button");
check("a template literal in a binding and an interpolation", button.title == "Hi Ama" && button.textContent == "1 item · 3", button.textContent);
button.click(); button.click(); list.push(3); name.value = "Kofi";
check("count++ in a handler writes the ref, and everything stays live", count.value == 3 && button.textContent == "3 items · 4" && button.title == "Hi Kofi", button.textContent);

is("a template literal inside brackets isn't mistaken for an arrow's parameters", "(`)` + x)", ")1", { x: 1 });
const deep = document.body.appendChild(document.createElement("div"));
createApp({ setup: () => ({}), template: "<p>{{ `${ { a: { b: 1 }}.a.b }` }}</p>" }).mount(deep);
check("an interpolation holding }} inside a template literal's expression", deep.textContent == "1", deep.textContent);

check("no errors", !errors.length, errors.join(" | "));
check("no warnings", !warnings.length, warnings.join(" | "));
