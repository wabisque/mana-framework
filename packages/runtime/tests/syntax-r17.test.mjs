/*
 * R17, the rest of JavaScript that templates take: object literals' computed and numeric keys, methods and
 * accessors (with `this` inside a template's own functions), regular-expression literals, `switch`,
 * function declarations hoisted, and labels.
 */
import { check } from "@mana-js/testing/check";
import { useDom } from "@mana-js/testing/dom";

const w = useDom('<main id="app"></main>');

const warnings = [], errors = []; console.warn = m => warnings.push(m); console.error = (m, e) => errors.push(`${m} ${e?.message ?? ""}`);
const { ScriptParser } = await import("@mana-js/parser"); const { Evaluator, Environment, createApp } = await import("@mana-js/runtime"); const { ref } = await import("@mana-js/reactivity");

const parse = (code, syntax = "body") => ScriptParser.exec(`"${code}"`, { start: 1, terminator: '"', syntax }).node;
const run = (code, bindings = {}) => Evaluator.exec(parse(code), new Environment(bindings));
const err = (code, bindings = {}) => { try { run(code, bindings); return "no error"; } catch(e) { return e.message; } };
const text = v => JSON.stringify(v, (k, x) => x instanceof RegExp ? String(x) : x === undefined ? "undefined" : x);
const is = (label, code, expected, bindings) => { let got; try { got = run(code, bindings); } catch(e) { got = "threw: " + e.message; } check(`${label}: ${code}`, text(got) == text(expected), text(got)); };

// ---------- Object literals ----------
is("a computed key", "({ [name]: 1, [`${name}2`]: 2 })", { on: 1, on2: 2 }, { name: "on" });
is("a computed key's expression can be a sequence", "({ [(0, 'b')]: 1 })", { b: 1 });
is("a symbol as a computed key", "({ [key]: 1 })[key]", 1, { key: Symbol("k") });
is("numeric keys, as text", "Object.keys({ 1: 'a', 2.5: 'b', 0x10: 'c', 10n: 'd' })", ["1", "10", "16", "2.5"]);
is("a method", "({ n: 21, double() { return this.n * 2 } }).double()", 42);
is("a method with a computed name and parameters", "({ [name](a, ...rest) { return a + rest.length } })[name](1, 2, 3)", 3, { name: "m" });
is("a getter and a setter of one key", "const o = { first: 'Ama', last: 'Mensah', get full() { return `${this.first} ${this.last}` }, set full(value) { const [first, last] = value.split(' '); this.first = first; this.last = last } }; o.full = 'Kofi Boateng'; return [o.full, o.first, Object.keys(o)]", ["Kofi Boateng", "Kofi", ["first", "last", "full"]]);
is("accessors with computed and string keys", "const o = { get [name]() { return 1 }, get 'a b'() { return 2 }, get 3() { return 4 } }; return [o.k, o['a b'], o[3]]", [1, 2, 4], { name: "k" });
is("an accessor's name can be a reserved word", "({ get default() { return 'd' } }).default", "d");
is("get and set are still ordinary keys", "({ get: 1, set: 2 })", { get: 1, set: 2 });
is("…and shorthands and methods", "const get = 5; return [{ get }.get, { set() { return 6 } }.set()]", [5, 6]);
is("a later property replaces an accessor, as in JavaScript", "const o = { set x(v) { this.y = v }, x: 1 }; return [o.x, o.y]", [1, undefined]);
check("a getter takes no parameters", err("({ get x(a) { return 1 } })").startsWith(`The getter "x" can't take parameters`), err("({ get x(a) { return 1 } })"));
check("a setter takes exactly one", err("({ set x() {} })").startsWith(`The setter "x" takes exactly one parameter`), err("({ set x() {} })"));
check("an accessor needs its (", err("({ get x: 1 })").startsWith(`A "get" accessor needs "(" after its name`), err("({ get x: 1 })"));
check("a computed key can't be a shorthand", err("({ [k] })").startsWith("Unexpected"), err("({ [k] })"));
check("…nor be left open", err("({ [k: 1 })") != "no error", err("({ [k: 1 })"));
check("the property node says what it is", (n => n.properties.map(p => p.kind).join() == "value,get,set,value" && n.properties[3].key.type == "computedKey" && n.properties[1].source == "get a() { return 1 }")(parse("({ a: 1, get a() { return 1 }, set a(v) {}, [b]() {} })", "expression").expression));

// this
is("this, in an arrow inside a method, is the method's", "({ n: 4, f() { return (() => this.n)() } }).f()", 4);
is("this in a template literal inside a method", "({ n: 2, f() { return `${this.n}!` } }).f()", "2!");
is("this in a function called with new", "function Point(x) { this.x = x } return new Point(3).x", 3);
is("this in a function called on an object", "const f = function() { return this.v }; return f.call({ v: 7 })", 7);
check("this outside any function is refused", err("this").startsWith(`"this" only works inside a function written here`), err("this"));
check("…in an arrow outside any function too", err("(() => this)()").startsWith(`"this" only works`), err("(() => this)()"));
check("…and in a template literal", err("`${this}`").startsWith(`"this" only works`), err("`${this}`"));

// ---------- Regular expressions ----------
is("a regular expression", "/ab+c/i.test('xABBC')", true);
is("in a call", "'a1b2'.replace(/\\d/g, '#')", "a#b#");
is("a / in a class needs no escape", "/[/]/.test('/')", true);
is("an escaped /", "/a\\/b/.test('a/b')", true);
is("each evaluation makes a new one, as in JavaScript", "const make = () => /a/g; return make() === make()", false);
is("after keywords", "[typeof /x/, 'a' in { a: /x/ }]", ["object", true]);
is("division after a value stays division", "let a = 8; a /= 2; return [a / 2, (6) / 3, [9][0] / 3, 1 / 2 / 4]", [2, 2, 3, 0.125]);
is("division after a name", "x / y / 2", 2, { x: 8, y: 2 });
is("flags", "[/a/gimsuy.flags, /a/d.hasIndices]", ["gimsuy", true]);
check("an invalid pattern fails as it's parsed", err("/(/").startsWith("Invalid regular expression /(/"), err("/(/"));
check("invalid flags too", err("/a/q").startsWith("Invalid regular expression /a/q"), err("/a/q"));
check("an unclosed one", err("/abc").startsWith("Unclosed regular expression"), err("/abc"));
check("its node", (n => n.type == "regex" && n.pattern == "a+" && n.flags == "g")(parse("/a+/g", "expression")));

// ---------- switch ----------
const sw = "let r = ''; switch(n) { case 1: r += 'one'; case 2: r += 'two'; break; case 3: r += 'three'; default: r += 'other' } return r";
is("falls through to a break", sw, "onetwo", { n: 1 });
is("starts at its case", sw, "two", { n: 2 });
is("falls through into default", sw, "threeother", { n: 3 });
is("default when nothing matches", sw, "other", { n: 9 });
is("default may come first, and is used only when nothing matches", "switch(n) { default: return 'd'; case 2: return 'b' }", "b", { n: 2 });
is("cases compare with ===", "switch(n) { case '1': return 'text'; case 1: return 'number' }", "number", { n: 1 });
is("tests are evaluated in order, up to the match", "const seen = []; const t = v => (seen.push(v), v); switch(2) { case t(1): case t(2): case t(3): } return seen", [1, 2]);
is("cases share one scope", "switch(1) { case 1: let x = 2; case 2: return x }", 2);
is("a case's test can be a conditional", "switch(1) { case n ? 1 : 2: return 'yes' }", "yes", { n: true });
is("continue inside a switch goes to the loop", "let s = 0; for(let i = 0; i < 5; i++) { switch(i) { case 2: continue; case 4: break; default: s += i } s += 10 } return s", 44);
is("break ends the switch, not the loop", "let n = 0; while(n < 3) { switch(n) { case 1: break } n++ } return n", 3);
is("no matching case and no default does nothing", "switch(5) { case 1: return 'x' } return 'none'", "none");
check("one default only", err("switch(1) { default: break; default: }").startsWith(`A "switch" can only have one "default"`), err("switch(1) { default: break; default: }"));
check("a case needs its :", err("switch(1) { case 1 return }") != "no error", err("switch(1) { case 1 return }"));
check("unclosed", err("switch(1) { case 1: ") != "no error", err("switch(1) { case 1: "));
check("its node", (n => n.type == "switch" && n.cases.length == 2 && n.cases[1].test == null)(parse("switch(a) { case 1: b(); default: }").statements[0]));

// ---------- Hoisting ----------
is("a function can be called before it's declared", "return twice(3); function twice(n) { return n * 2 }", 6);
is("in a block too", "{ return inner(); function inner() { return 'inner' } }", "inner");
is("a declaration needs no ;", "function a() { return 1 } function b() { return 2 } return a() + b()", 3);
check("a lone named function is still a value (a handler)", typeof run("function handle(e) { return e }") == "function");

// ---------- Labels ----------
is("break and continue name a loop", "const out = []; outer: for(let i = 0; i < 3; i++) { for(let j = 0; j < 3; j++) { if(j == 1) continue outer; if(i == 2) break outer; out.push(`${i}${j}`) } } return out", ["00", "10"]);
is("break leaves a labeled block", "a: { if(true) break a; return 'no' } return 'yes'", "yes");
is("several labels on one loop", "let n = 0; a: b: for(const x of [1, 2, 3]) { n++; continue a } return n", 3);
is("a labeled while and do", "let n = 0; w: while(true) { do { n++; if(n > 2) break w } while(true) } return n", 3);
check("break names only a label around it", err("for(;;) { break nowhere }").startsWith(`There's no label "nowhere"`), err("for(;;) { break nowhere }"));
check("continue names only a loop's label", err("x: { for(;;) { continue x } }").startsWith(`"continue x" needs "x" to be a loop's label`), err("x: { for(;;) { continue x } }"));
check("a label can't be reused inside itself", err("a: a: ;").startsWith(`The label "a" is already in use`), err("a: a: ;"));
check("a label can't hold a declaration", err("a: let x = 1").startsWith("A declaration can't be"), err("a: let x = 1"));
check("break outside a loop, switch or label", err("break").startsWith(`"break" only works inside a loop or a "switch"`), err("break"));
check("a label doesn't reach into a function", err("a: { const f = () => { break a } }").startsWith(`There's no label "a"`), err("a: { const f = () => { break a } }"));

// ---------- In templates ----------
const name = ref("active");
const app = createApp({
  setup: () => ({ name, on: ref(true), log: ref(""), code: ref("A-12") }),
  template: `<p :class="{ [name]: on, [name + '-x']: !on }">{{ ({ n: 2, get twice() { return this.n * 2 } }).twice }}</p>`
    + `<i>{{ /^[A-Z]-\\d+$/.test(code) ? 'valid' : 'invalid' }}</i>`
    + `<button @click="switch(log.length) { case 0: log = 'first'; break; default: log += '!' }">go</button><b>{{ log }}</b>`,
});
app.mount("#app");
const q = s => w.document.querySelector(s);
check("a computed key in :class", q("p").className == "active", q("p").className);
check("a getter in {{ }}", q("p").textContent == "4", q("p").textContent);
check("a regular expression in {{ }}", q("i").textContent == "valid", q("i").textContent);
q("button").click(); q("button").click();
check("a switch in a handler", q("b").textContent == "first!", q("b").textContent);
name.value = "chosen";
check("a computed key follows what it reads", q("p").className == "chosen", q("p").className);
check("nothing warned", warnings.length == 0, warnings.join(" | "));
check("nothing failed", errors.length == 0, errors.join(" | "));
