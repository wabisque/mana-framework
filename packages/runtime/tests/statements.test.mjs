import { check } from "@mana-js/testing/check";
import { useDom } from "@mana-js/testing/dom";

const w = useDom('<main id="app"></main>');

const warnings = [], errors = []; console.warn = m => warnings.push(m); console.error = (m, e) => errors.push(`${m} ${e?.message ?? ""}`);
const { ScriptParser } = await import("@mana-js/parser"); const { Evaluator, Environment, createApp } = await import("@mana-js/runtime"); const { ref } = await import("@mana-js/reactivity");

const body = code => ScriptParser.exec(`"${code}"`, { start: 1, terminator: '"', syntax: "body" }).node;
const expr = code => ScriptParser.exec(`"${code}"`, { start: 1, terminator: '"' }).node;
const err = (code, f = body) => { try { f(code); return "ok"; } catch(e) { return e.message; } };
const show = s => !s ? "-" : s.type == "block" ? `{${s.statements.map(show).join(";")}}` : s.type == "if" ? `if(${s.test.source})${show(s.consequent)}${s.alternate ? " else " + show(s.alternate) : ""}` : s.type == "return" ? `return${s.argument ? " " + s.argument.source : ""}` : s.type == "declaration" ? `${s.kind} ${s.declarators.map(d => d.target.source + (d.init ? "=" + d.init.source : "")).join(",")}` : s.type == "body" ? s.statements.map(show).join("; ") : s.source;
// shapes
for(const [code, expected] of [
  ["a()", "a()"], ["return", "return"], ["return a + 1", "return a + 1"], ["return;", "return"],
  ["let a = 1, b; b = a", "let a=1,b; b = a"], ["const x = 2", "const x=2"],
  ["if (a) b()", "if(a)b()"], ["if (a) b(); c()", "if(a)b(); c()"], ["if (a) b(); else c()", "if(a)b() else c()"],
  ["if (a) { b(); c() } else { d() }", "if(a){b();c()} else {d()}"], ["if (a) b(); else if (c) d(); else e()", "if(a)b() else if(c)d() else e()"],
  ["if (a) if (b) c(); else d()", "if(a)if(b)c() else d()"], ["if (a) return; b()", "if(a)return; b()"], ["if (a) {} b()", "if(a){}; b()"],
  ["{ let a = 1; a }", "{let a=1;a}"], ["if (a) ; b()", "if(a){}; b()"], ["if (a ? b : c) d()", "if(a ? b : c)d()"], ["if (a) x = { b: 1 }", "if(a)x = { b: 1 }"],
  ["if (a) return { b: 1 }", "if(a)return { b: 1 }"], ["const f = () => { return 1 }; f()", "const f=() => { return 1 }; f()"],
]) { const node = body(code); check(`parses ${code}`, show(node) == expected, show(node)); }
check("a single expression is still an expression", body("a = 1").type == "assignment");
check("a lone return is a body", body("return a").type == "body");
check("function bodies take statements", show(expr("function (a) { if (a) return 1; return 2 }").body) == "if(a)return 1; return 2");
check("const needs a value", err("const a").includes(`"const a" needs a value`), err("const a"));
check("a declaration alone as an if branch", err("if (a) let b = 1").includes("put it in a block"), err("if (a) let b = 1"));
check("else without if", err("else b()").startsWith("Unexpected"), err("else b()"));
check("if without its condition", err("if").includes("missing its condition"), err("if"));
check("if without a statement", err("if (a)").includes("Expected a statement"), err("if (a)"));
check("unclosed block", err("{ a()") == `The "{" is never closed (line 1, column 2).`, err("{ a()"));
check("return isn't allowed in an expression", err("return a", expr).includes("reserved word"), err("return a", expr));
check("an object as a statement needs brackets (as in JavaScript)", body("({ a: 1 })").type == "group");
check("let as a name after a dot still works", expr("a.let").type == "member");
// evaluation
const count = ref(0), seen = ref("");
const env = new Environment({ count, seen });
const run = code => Evaluator.exec(body(code), env);
check("return gives the value", run("return 5") === 5);
check("statements after return don't run", (run("count = 1; return 2; count = 3"), count.value === 1));
check("if / else", run("if (count > 0) return 'pos'; else return 'neg'") === "pos");
check("else if chains", run("if (count > 5) return 'a'; else if (count > 0) return 'b'; else return 'c'") === "b");
check("let and assignment", run("let total = 0; total = total + 2; total = total * 10; return total") === 20);
check("const can't be reassigned", (() => { try { run("const k = 1; k = 2"); return false; } catch(e) { return e.message.includes(`"k": it's a constant`); } })());
check("declaring twice", (() => { try { run("let a = 1; let a = 2"); return false; } catch(e) { return e.message.includes(`"a" is already declared`); } })());
check("a block has its own scope", run("let a = 1; { let a = 2; seen = 'inner ' + a } return a") === 1 && seen.value == "inner 2");
check("declarations don't leak between runs", run("let x = 1; return x") === 1 && run("let x = 2; return x") === 2);
check("a block-bodied arrow function returns", run("const sq = (n) => { if (n < 0) return 0; return n * n }; return sq(4) + sq(-1)") === 16);
check("a function expression with a loopless recursion", run("const f = function fact(n) { if (n < 2) return 1; return n * fact(n - 1) }; return f(5)") === 120);
// in a template
{ const step = ref(0), message = ref("");
  const C = { setup() { return { step, message }; }, template: `<button @click="if (step >= 2) { message = 'done'; return } step = step + 1; message = 'step ' + step;">go</button><p>{{ message }}</p>` };
  errors.length = 0; const a = createApp(C); a.mount("#app"); const b = document.querySelector("#app button"), p = document.querySelector("#app p");
  for(let i = 0; i < 4; i++) b.dispatchEvent(new w.Event("click"));
  check("a handler with if, a block and return", step.value === 2 && p.textContent == "done" && errors.length == 0, `${step.value} ${p.textContent} ${errors.join()}`);
  a.unmount(); }
