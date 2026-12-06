import { check } from "@mana-js/testing/check";
import { useDom } from "@mana-js/testing/dom";

const w = useDom('<main id="app"></main>');

const warnings = []; console.warn = m => warnings.push(m);
const { ScriptParser } = await import("@mana-js/parser"); const { Evaluator, Environment } = await import("@mana-js/runtime"); const { ref, effect } = await import("@mana-js/reactivity");

const parse = code => ScriptParser.exec(`"${code}"`, { start: 1, terminator: '"' }).node;
const shape = n => n.type == "binary" || n.type == "logical" ? `(${shape(n.left)} ${n.operator} ${shape(n.right)})` : n.type == "unary" ? `(${n.operator}${n.operator == "typeof" ? " " : ""}${shape(n.argument)})` : n.type == "group" ? `[${shape(n.expression)}]` : n.type == "conditional" ? `(${shape(n.test)} ? ${shape(n.consequent)} : ${shape(n.alternate)})` : n.type == "assignment" ? `(${shape(n.target)} = ${shape(n.value)})` : n.type == "member" ? `${shape(n.object)}.${n.property.name}` : n.type == "call" ? `${shape(n.callee)}()` : n.source;
const err = code => { try { parse(code); return "ok"; } catch(e) { return e.message; } };
const total = ref(10), items = ref(null), name = ref(""), count = ref(0);
const env = new Environment({ total, items, name, count, big: 10n, label: "x", fn() { return 1; } });
const run = code => Evaluator.exec(parse(code), env);
// numbers
for(const [code, value] of [["0", 0], ["42", 42], ["1.5", 1.5], [".5", .5], ["1e3", 1000], ["2.5E-2", 0.025], ["1_000_000", 1e6], ["0xff", 255], ["0b1010", 10], ["0o17", 15], ["10n", 10n], ["0x1Fn", 31n]])
  check(`number ${code}`, run(code) === value, String(run(code)));
check("1px isn't a number", err("1px").startsWith("Unexpected"), err("1px"));
check("a number can't follow a value", err("a 1").startsWith("Unexpected"), err("a 1"));
// precedence and grouping
for(const [code, expected] of [
  ["1 + 2 * 3", "(1 + (2 * 3))"], ["1 * 2 + 3", "((1 * 2) + 3)"], ["10 - 4 - 3", "((10 - 4) - 3)"], ["2 ** 3 ** 2", "(2 ** (3 ** 2))"],
  ["-a", "(-a)"], ["-a + b", "((-a) + b)"], ["a - -b", "(a - (-b))"], ["+a", "(+a)"], ["!a && b", "((!a) && b)"],
  ["a || b && c", "(a || (b && c))"], ["a && b || c", "((a && b) || c)"], ["a ?? b", "(a ?? b)"], ["a ?? (b || c)", "(a ?? [(b || c)])"],
  ["a === b && c > d", "((a === b) && (c > d))"], ["a || b ? c : d", "((a || b) ? c : d)"], ["x = a || b", "(x = (a || b))"], ["typeof a === 'string'", "((typeof a) === 'string')"],
  ["a % b * c", "((a % b) * c)"], ["a.b * -c.d", "(a.b * (-c.d))"], ["(-a) ** 2", "([(-a)] ** 2)"],
]) check(`parses ${code}`, shape(parse(code)) == expected, shape(parse(code)));
check("-a ** 2 needs brackets", err("-a ** 2").includes(`The operand before "**"`), err("-a ** 2"));
check("?? next to || needs brackets", err("a ?? b || c").includes(`"??" can't be mixed`), err("a ?? b || c"));
check("?? next to && needs brackets", err("a ?? b && c").includes(`"??" can't be mixed`));
check("|| then ?? too", err("a || b ?? c").includes(`"??" can't be mixed`));
check("typeof as a name after a dot still works", shape(parse("a.typeof")) == "a.typeof");
// evaluation
for(const [code, value] of [
  ["total - 4", 6], ["total * 2 + 1", 21], ["total / 4", 2.5], ["total % 3", 1], ["2 ** 10", 1024], ["2 ** 3 ** 2", 512], ["-total", -10], ["+'3'", 3], ["- -total", 10],
  ["'5' - 2", 3], ["'5' + 2", "52"], ["total > 5 && total < 20", true], ["count || 'none'", "none"], ["count ?? 'none'", 0], ["items ?? 'none'", "none"], ["name && name.length", ""],
  ["typeof label", "string"], ["typeof fn", "function"], ["typeof big", "bigint"], ["big * 2n", 20n], ["big ** 2n", 100n], ["-big", -10n], ["7n / 2n", 3n], ["(1 + 2) * 3", 9], ["0.1 + 0.2 === 0.3", false],
]) { const got = run(code); check(`evaluates ${code}`, Array.isArray(value) ? Array.isArray(got) : got === value, String(got)); }
const throws = code => { try { run(code); return "no error"; } catch(e) { return e.message; } };
check("BigInt mixed with a number throws", throws("big + 1").includes("BigInt"), throws("big + 1"));
check("+BigInt throws", throws("+big").includes("BigInt"));
check("&& doesn't evaluate the right side when the left decides", throws("items && items.length") === "no error" && run("items && items.length") === null);
check("|| doesn't either", throws("'x' || items.length") === "no error");
// tracking: only the evaluated side is tracked
{ let runs = 0; const a = ref(false), b = ref(1); effect(() => { runs++; Evaluator.exec(parse("a && b"), new Environment({ a, b })); });
  b.value = 2; check("the right side of && isn't tracked while the left is falsy", runs == 1);
  a.value = true; b.value = 3; check("and is once it's evaluated", runs == 3, `runs ${runs}`); }
// in a template
const { createApp } = await import("@mana-js/runtime");
const C = { setup() { return { total, count }; }, template: `<p :data-half="total / 2">{{ total * 1.5 }}|{{ count > 0 ? count : 'none' }}|{{ -total }}</p>` };
const a = createApp(C); a.mount("#app"); const p = document.querySelector("#app p");
check("numbers and operators in a template", p.textContent == "15|none|-10" && p.getAttribute("data-half") == "5", p.outerHTML);
total.value = 4; count.value = 2; check("and they stay live", p.textContent == "6|2|-4" && p.getAttribute("data-half") == "2");
a.unmount();
