import { check } from "@mana-js/testing/check";
import { useDom } from "@mana-js/testing/dom";

const w = useDom('<main id="app"></main>');

const warnings = [], errors = []; console.warn = m => warnings.push(m); console.error = (m, e) => errors.push(`${m} ${e?.message ?? ""}`);
const { ScriptParser } = await import("@mana-js/parser"); const { Evaluator, Environment, createApp } = await import("@mana-js/runtime"); const { ref, reactive } = await import("@mana-js/reactivity");

const parse = (code, syntax = "body") => ScriptParser.exec(`"${code}"`, { start: 1, terminator: '"', syntax }).node;
const run = (code, bindings = {}) => Evaluator.exec(parse(code), new Environment(bindings));
const err = (code, bindings = {}) => { try { run(code, bindings); return "no error"; } catch(e) { return e?.message ?? String(e); } };
const perr = (code, syntax = "body") => { try { parse(code, syntax); return "no error"; } catch(e) { return e.message; } };
const is = (label, code, expected, bindings) => { let got; try { got = run(code, bindings); } catch(e) { got = "threw: " + (e?.message ?? e); } check(`${label}: ${code}`, JSON.stringify(got) == JSON.stringify(expected), JSON.stringify(got)); };

// while, do…while
is("while", "let i = 0, total = 0; while (i < 4) { total = total + i; i++ } return total", 6);
is("while with an expression body", "let i = 0; while (i < 3) i++; return i", 3);
is("while with an empty body", "let i = 0; while (i++ < 3); return i", 4);
is("do…while runs once first", "let n = 10; do { n++ } while (n < 5); return n", 11);
is("do…while with an expression body", "let n = 0; do n++; while (n < 3); return n", 3);
is("break and continue", "let out = []; let i = 0; while (true) { i++; if (i == 2) continue; if (i > 4) break; out.push(i) } return out", [1, 3, 4]);
is("continue in do…while goes to the test", "let i = 0, seen = 0; do { i++; if (i % 2) continue; seen++ } while (i < 6); return seen", 3);

// for
is("for", "let s = ''; for (let i = 0; i < 3; i++) s = s + i; return s", "012");
is("for with empty parts", "let i = 0; for (;;) { if (++i == 5) break } return i", 5);
is("for with an expression init", "let i; for (i = 2; i < 5; i++) {} return i", 5);
is("for with two declarators", "let n = 0; for (let i = 0, j = 3; i < j; i++) n++; return n", 3);
is("each turn has its own let", "const fs = []; for (let i = 0; i < 3; i++) fs.push(() => i); return fs.map(f => f())", [0, 1, 2]);
is("a return inside a loop inside a function", "const find = list => { for (let i = 0; i < list.length; i++) { if (list[i] > 2) return i } return -1 }; return [find([1, 5]), find([1])]", [1, -1]);
is("nested loops: break leaves the inner one", "let n = 0; for (let i = 0; i < 3; i++) { for (let j = 0; j < 3; j++) { if (j == 1) break; n++ } } return n", 3);

// for…of, for…in
is("for…of", "let total = 0; for (const n of [1, 2, 3]) total = total + n; return total", 6);
is("for…of with a pattern", "const out = []; for (const [key, value] of Object.entries({ a: 1, b: 2 })) out.push(key + value); return out", ["a1", "b2"]);
is("for…of over a string, a Set, a Map", "let s = ''; for (const c of 'ab') s = s + c; for (const v of new Set([1, 1])) s = s + v; for (const [k, v] of new Map([['x', 2]])) s = s + k + v; return s", "ab1x2");
is("for…of stops reading when it breaks (lazily)", "let n = 0; for (const v of gen()) { n++; if (n == 2) break } return n", 2, { gen: function* () { let i = 0; while(true) yield i++; } });
is("for…in", "const keys = []; for (const k in { a: 1, b: 2 }) keys.push(k); return keys", ["a", "b"]);
is("for…in over null goes round no times", "let n = 0; for (const k in nothing) n++; return n", 0, { nothing: null });
is("a let loop name can be reassigned in its turn", "const out = []; for (let n of [1, 2]) { n = n * 10; out.push(n) } return out", [10, 20]);
check("a const loop name can't", err("for (const n of [1]) n = 2").includes("constant"), err("for (const n of [1]) n = 2"));
check("for…of over something not iterable", err("for (const x of 5) {}").includes("isn't iterable"), err("for (const x of 5) {}"));
check("for…of needs let or const", perr("for (x of list) {}").includes("declares its name"), perr("for (x of list) {}"));
check("for…in needs let or const", perr("for (x in o) {}").includes("declares its name"), perr("for (x in o) {}"));
check("a for needs both semicolons", perr("for (let i = 0) {}").includes(`Expected ";"`), perr("for (let i = 0) {}"));
check("a loop needs a body", perr("while (a)").includes("Expected a statement"), perr("while (a)"));
check("a declaration can't be a loop's whole body", perr("while (a) let b = 1").includes("put it in a block"), perr("while (a) let b = 1"));
check("do needs its while", perr("do { a() }").startsWith(`The "do" isn't finished (line 1, column `), perr("do { a() }"));
check("break outside a loop", perr("break").includes("only works inside a loop") && perr("while (a) { const f = () => { break } }").includes("only works inside a loop"));
check("continue names only a label around it (R17)", perr("while (a) { continue x }").startsWith(`There's no label "x"`), perr("while (a) { continue x }"));
check("loop nodes", (b => b.statements.map(s => s.type).join() == "for,forOf,forIn,while,doWhile")(parse("for (;;) {} for (const a of b) {} for (let k in o) {} while (a) {} do {} while (b)")));
check("a lone loop is a body, not an expression", parse("while (a) b()").type == "body");

// try, catch, finally, throw
is("throw and catch", "try { throw new Error('boom') } catch (e) { return e.message }", "boom");
is("catch without a name", "try { null.x } catch { return 'caught' }", "caught");
is("catch with a pattern", "try { throw { code: 7 } } catch ({ code }) { return code }", 7);
is("finally always runs", "const log = []; try { log.push('a') } finally { log.push('b') } try { throw 1 } catch { log.push('c') } finally { log.push('d') } return log", ["a", "b", "c", "d"]);
is("a return in try still runs finally", "const log = []; const f = () => { try { return 'try' } finally { log.push('finally') } }; return [f(), log]", ["try", ["finally"]]);
is("a return in finally overrides", "const f = () => { try { throw 1 } finally { return 'finally' } }; return f()", "finally");
is("errors from functions are caught", "try { f() } catch (e) { return e.name }", "TypeError", { f: () => { throw new TypeError("x"); } });
is("break inside try inside a loop", "let n = 0; while (true) { try { n++; if (n >= 3) break } finally { n = n + 10 } } return n", 22);
check("an uncaught throw leaves the body", err("throw 'plain'") == "plain", err("throw 'plain'"));
check("throw needs a value", perr("throw").includes(`"throw" needs a value`), perr("throw"));
check("try needs catch or finally", perr("try { a() } b()").includes(`needs a "catch" or a "finally"`) && perr("try { a() }").includes(`needs a "catch" or a "finally"`));
check("try needs a block", perr("try a()").startsWith("Unexpected"), perr("try a()"));
check("a catch takes one name", perr("try {} catch (a, b) {}").includes("one name or pattern"), perr("try {} catch (a, b) {}"));
check("if…else around a try", run("if (x) try { throw 1 } catch { return 'a' } else return 'b'", { x: true }) == "a" && run("if (x) try { throw 1 } catch { return 'a' } else return 'b'", { x: false }) == "b");
check("the try node", (t => t.type == "try" && t.handler.param.name == "e" && t.finalizer.type == "block")(parse("try { a() } catch (e) { b() } finally { c() }").statements?.[0] ?? parse("try { a() } catch (e) { b() } finally { c() }")));

// In a handler
const items = reactive([3, 1, 2]); const total = ref(0); const message = ref("");
const root2 = document.getElementById("app");
createApp({ setup: () => ({ items, total, message }), template: `<div>
  <button class="sum" @click="let s = 0; for (const n of items) { if (n == 1) continue; s = s + n } total = s">sum</button>
  <button class="safe" @click="try { JSON.parse('{') } catch (e) { message = 'bad JSON' }">parse</button>
  <p>{{ total }} {{ message }}</p>
</div>` }).mount(root2);
root2.querySelector(".sum").click(); root2.querySelector(".safe").click();
check("loops, continue, try and catch in event handlers", root2.querySelector("p").textContent == "5 bad JSON", root2.querySelector("p").textContent);

check("no errors", !errors.length, errors.join(" | "));
check("no warnings", !warnings.length, warnings.join(" | "));
