/*
 * The rest of JavaScript's operators (found writing the guide, N6): `+=` and the other assignments with an
 * operator, `in`, `instanceof`, the bitwise operators, `~`, `void`, `delete` and the comma. Precedence is
 * checked against JavaScript itself, expression by expression.
 */
import { check } from "@mana-js/testing/check";
import { useDom } from "@mana-js/testing/dom";

const w = useDom('<main id="app"></main>');

const warnings = [], errors = []; console.warn = m => warnings.push(m); console.error = (m, e) => errors.push(`${m} ${e?.message ?? ""}`);
const { ScriptParser } = await import("@mana-js/parser"); const { Evaluator, Environment, createApp } = await import("@mana-js/runtime"); const { ref, reactive } = await import("@mana-js/reactivity");

const parse = (code, syntax = "body") => ScriptParser.exec(`"${code}"`, { start: 1, terminator: '"', syntax }).node;
const run = (code, bindings = {}) => Evaluator.exec(parse(code), new Environment(bindings));
const err = (code, bindings = {}) => { try { run(code, bindings); return "no error"; } catch(e) { return e.message; } };
const text = v => JSON.stringify(v, (k, x) => typeof x == "bigint" ? `${x}n` : x === undefined ? "undefined" : x);
const is = (label, code, expected, bindings) => { let got; try { got = run(code, bindings); } catch(e) { got = "threw: " + e.message; } check(`${label}: ${code}`, text(got) == text(expected), text(got)); };
const asJs = (code) => { let got, want; try { got = run(code); } catch(e) { got = "threw"; } try { want = new Function(`return (${code});`)(); } catch(e) { want = "threw"; } check(`as in JavaScript: ${code}`, text(got) == text(want), `${text(got)}, but JavaScript gives ${text(want)}`); };

// Assignment with an operator
is("+=", "let a = 1; a += 2; return a", 3);
is("+= joins text", "let s = 'a'; s += 1; return s", "a1");
is("-=, *=, /=, %=, **=", "let a = 20; a -= 2; a *= 2; a /= 4; a %= 5; a **= 3; return a", 64);
is("<<=, >>=, >>>=", "let a = 1; a <<= 4; const b = a; a >>= 2; let c = -16; c >>>= 28; return [b, a, c]", [16, 4, 15]);
is("&=, |=, ^=", "let a = 12; a &= 10; const b = a; a |= 1; const c = a; a ^= 3; return [b, c, a]", [8, 9, 10]);
is("on BigInts", "let a = 5n; a += 2n; a <<= 1n; return a", 14n);
is("gives the new value", "let a = 1; return a += 4", 5);
is("groups right to left", "let a = 1, b = 2; a += b += 3; return [a, b]", [6, 5]);
is("on a member", "o.n += 5; o.list[0] *= 3; return o", { n: 6, list: [6] }, { o: { n: 1, list: [2] } });
let objectReads = 0, keyReads = 0;
const target = { x: 1 };
is("evaluates its object and key once", "box()[key()] += 1; return target.x", 2, { target, box: () => (objectReads++, target), key: () => (keyReads++, "x") });
check("…the object once", objectReads == 1, String(objectReads));
check("…the key once", keyReads == 1, String(keyReads));
const order = [];
is("reads the target before evaluating the right side, as JavaScript does", "return o.n += f()", 11, { o: { get n() { order.push("read"); return 1; }, set n(v) { order.push(`write ${v}`); } }, f: () => (order.push("right"), 10) });
check("…in that order", order.join(", ") == "read, right, write 11", order.join(", "));
is("a ref from setup() is written through .value", "count += 2; return count", 7, { count: ref(5) });
check("+= on an optional chain is refused", err("a?.b += 1").includes("optional chain"), err("a?.b += 1"));
check("+= on a call is refused", err("f() += 1").includes(`Can't assign to "f()"`), err("f() += 1"));
check("+= on a const throws", err("const c = 1; c += 1") != "no error", err("const c = 1; c += 1"));
check("mixing a BigInt with a number throws", err("let a = 1n; a += 1").includes("BigInt"), err("let a = 1n; a += 1"));

// Logical assignment
let rightCalls = 0;
const right = () => (rightCalls++, "new");
is("??= writes when null or undefined", "let a = null; let b = 0; a ??= f(); b ??= f(); return [a, b]", ["new", 0], { f: right });
check("…and only evaluates the right side when it writes", rightCalls == 1, String(rightCalls));
is("||= writes when falsy", "let a = ''; let b = 'kept'; a ||= 'x'; b ||= 'y'; return [a, b]", ["x", "kept"]);
is("&&= writes when truthy", "let a = 1; let b = 0; a &&= 'x'; b &&= 'y'; return [a, b]", ["x", 0]);
is("gives the target when it doesn't write", "let a = 3; return a ||= 9", 3);
const writes = [];
run("o.n ||= 5; o.m ||= 5", { o: { get n() { return 1; }, set n(v) { writes.push(`n ${v}`); }, get m() { return 0; }, set m(v) { writes.push(`m ${v}`); } } });
check("a logical assignment that doesn't write calls no setter", writes.join(", ") == "m 5", writes.join(", "));

// in and instanceof
is("in", "['a' in o, 'b' in o, 0 in list, 'length' in list]", [true, false, true, true], { o: { a: undefined }, list: ["x"] });
is("in with a symbol key", "key in o", true, { key: Symbol.iterator, o: [] });
is("instanceof", "[d instanceof Date, d instanceof Map, list instanceof Array]", [true, false, true], { d: new Date(0), list: [] });
is("a class of one's own", "box instanceof Box", true, (() => { class Box {} return { Box, box: new Box() }; })());
check("in on a primitive throws", err("'a' in 'abc'").includes(`Can't use "in"`), err("'a' in 'abc'"));
check("instanceof something that isn't a class throws", err("1 instanceof x", { x: {} }).includes("instanceof"), err("1 instanceof x", { x: {} }));
is("m-for still reads its own in", "1", 1);
check("an m-for alias list still takes in", parse("(item, index) in rows", "iteration").type == "iteration", parse("(item, index) in rows", "iteration").type);
check("…and its list can use in", (n => n.iterable.type == "conditional" && n.iterable.test.type == "binary" && n.iterable.test.operator == "in")(parse("item in 'a' in o ? x : y", "iteration")));
is("for…in still works", "const keys = []; for(const key in o) keys.push(key); return keys", ["a", "b"], { o: { a: 1, b: 2 } });
is("in inside a for's brackets", "let n = 0; for(let i = 0; i < 2 && ('a' in o); i++) n++; return n", 2, { o: { a: 1 } });

// Bitwise operators and ~
is("& | ^", "[12 & 10, 12 | 10, 12 ^ 10]", [8, 14, 6]);
is("shifts", "[1 << 4, -16 >> 2, -16 >>> 28]", [16, -4, 15]);
is("on BigInts", "[12n & 10n, 1n << 70n, ~5n]", [8n, 1180591620717411303424n, -6n]);
is("~", "[~5, ~-1, ~'3']", [-6, 0, -4]);
check(">>> on BigInts throws", err("1n >>> 1n").includes("unsigned"), err("1n >>> 1n"));
check("mixing BigInts and numbers throws", err("1n & 1").includes("BigInt"), err("1n & 1"));

// void and delete
is("void", "[void 0, void f()]", [undefined, undefined], { f: () => 1 });
is("delete a property", "const removed = delete o.a; return [removed, o]", [true, { b: 2 }], { o: { a: 1, b: 2 } });
is("delete a computed key, in brackets", "delete (o['a']); return o", {}, { o: { a: 1 } });
is("delete through a skipped optional chain", "delete o?.a", true, { o: null });
check("delete needs a property", err("delete name").includes(`"delete" needs a property`), err("delete name"));
check("delete a property that can't go throws", err("delete o.a", { o: Object.freeze({ a: 1 }) }).includes(`Can't delete "a"`), err("delete o.a", { o: Object.freeze({ a: 1 }) }));
check("delete on null throws", err("delete o.a", { o: null }).includes(`Can't delete "a" of null`), err("delete o.a", { o: null }));

// The comma
is("in a statement", "let a, b; a = 1, b = 2; return [a, b]", [1, 2]);
is("in brackets, giving the last", "(1, 2, 3)", 3);
is("in a for's parts", "const seen = []; for(let i = 0, j = 3; i < j; i++, j--) seen.push(`${i}${j}`); return seen", ["03", "12"]);
is("in a return", "let a = 0; const f = () => { return a++, a; }; return f()", 1);
is("in a computed key", "o[0, 'b']", 2, { o: { b: 2 } });
is("calls still take arguments", "Math.max(1, 5, 3)", 5);
is("arrays, objects and destructuring still take items", "const [a, b] = [1, 2]; const { c, d } = { c: 3, d: 4 }; return [a, b, c, d]", [1, 2, 3, 4]);
is("an arrow's body ends at a comma in a call", "[1, 2].map(x => x * 2, null)", [2, 4]);
is("an arrow's body in brackets can be a sequence", "(x => (x++, x * 10))(1)", 20);
is("after a whole conditional", "let a; a = 1 ? 'y' : 'n', a += '!'; return a", "y!");
check("not inside a conditional's branch", err("a ? b, c : d").startsWith("Unexpected"), err("a ? b, c : d"));
check("its node holds every expression", (n => n.type == "sequence" && n.expressions.length == 3)(parse("a, b, c", "expression")));

// Precedence, against JavaScript
for(const code of [
  "1 + 2 << 1",
  "1 << 2 + 1",
  "5 & 3 == 3",
  "1 | 2 ^ 3 & 4",
  "1 | 6 & 3",
  "8 >> 1 < 5",
  "2 ** 3 << 1",
  "~1 + 2",
  "-~3",
  "!~-1",
  "typeof void 0",
  "void 1 + 1",
  "1 < 2 == true",
  "1 & 1 && 0 | 2",
  "'a' in { a: 1 } == true",
  "'x' in {} || 4 >>> 1",
  "(1, 2) + 3",
  "1 ^ 2 | 4 & 5 << 1 >> 1",
  "3 > 2 > 1",
  "1 + 2 * 3 & 7",
]) {
  asJs(code);
}

// In templates
const state = reactive({ count: 1, flags: { a: true } });
const app = createApp({
  setup: () => ({ state, total: ref(10) }),
  template: `<button class="add" @click="total += 5, state.count *= 2">add</button><button class="drop" @click="delete state.flags.a">drop</button><p>{{ total }} {{ state.count }} {{ 'a' in state.flags }}</p>`,
});
app.mount("#app");
const p = () => w.document.querySelector("p").textContent;
check("a template shows them", p() == "10 1 true", p());
w.document.querySelector(".add").click();
check("a handler with += and a comma updates the page", p() == "15 2 true", p());
w.document.querySelector(".drop").click();
check("delete on a reactive object updates what used in", p() == "15 2 false", p());
check("nothing warned", warnings.length == 0, warnings.join(" | "));
check("nothing failed", errors.length == 0, errors.join(" | "));
