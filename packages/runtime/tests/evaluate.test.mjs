import { check } from "@mana-js/testing/check";
import { useDom } from "@mana-js/testing/dom";

const w = useDom('<main id="app"></main>');

const warnings = []; console.warn = m => warnings.push(m);
const { ScriptParser, TemplateParser } = await import("@mana-js/parser"); const { Evaluator, Environment } = await import("@mana-js/runtime"); const { ref, reactive, computed, effect } = await import("@mana-js/reactivity");

const evaluate = (code, env) => Evaluator.exec(ScriptParser.exec(`"${code}"`, { start: 1, terminator: '"' }).node, env);

const email = ref(""), errors = reactive({}), serverError = ref(null), submitting = ref(false), type = ref("password"), revealed = ref(false), id = "login-password", error = ref(undefined);
const env = new Environment({ email, errors, serverError, submitting, type, revealed, id, error, label: "Password", user: reactive({ name: "Ama", tags: { admin: true } }) });
const cases = [
  ["serverError", null], ["submitting ? 'Signing in…' : 'Sign in'", "Sign in"], ["{ 'is-submitting': submitting }", { "is-submitting": false }],
  ["errors.email", undefined], ["id + '-error'", "login-password-error"], ["!!error", false], ["type === 'password'", true], ["type === 'text'", false],
  ["revealed ? 'text' : type", "password"], ["{ pw: type === 'password' }", { pw: true }], ["revealed ? 'Hide password' : 'Show password'", "Show password"],
  ["user.name", "Ama"], ["user.tags.admin", true], ["label.length", 8], ["(1 === 1)".replace(/1/g, "id"), true],
  ["'it\\'s' + ' \\u0041\\x42\\n'", "it's AB\n"], ["Math.max === Math.max", true], ["undefined", undefined], ["null == undefined", true], ["'b' > 'a'", true], ["'10' < '9'", true], ["label < 'Q'", true],
  ["{ email, label }", { email: "", label: "Password" }], ["{ true: 1 === 1 }".replace("1 === 1", "submitting"), { true: false }],
];
for(const [code, expected] of cases) { const value = evaluate(code, env); check(code, JSON.stringify(value) === JSON.stringify(expected) && (typeof expected != "object" || expected === null || typeof value == "object"), JSON.stringify(value)); }

// reactivity: evaluating inside an effect tracks what the expression reads
{ const seen = []; effect(() => seen.push(evaluate("submitting ? 'Signing in…' : 'Sign in'", env)));
  submitting.value = true; submitting.value = false; check("effect re-runs when a ref in the expression changes", JSON.stringify(seen) == '["Sign in","Signing in…","Sign in"]', JSON.stringify(seen)); }
{ const seen = []; effect(() => seen.push(evaluate("errors.email", env) ?? "-")); errors.email = "Enter your email."; check("reactive member tracked", seen.at(-1) == "Enter your email.", JSON.stringify(seen)); }
{ const a = ref(true), b = ref("x"); let runs = 0; const e2 = new Environment({ a, b }); effect(() => { runs++; evaluate("a ? 'yes' : b", e2); }); b.value = "y";
  check("untaken branch isn't tracked", runs == 1, `runs ${runs}`); a.value = false; b.value = "z"; check("taken branch is", runs == 3, `runs ${runs}`); }
{ const doubled = computed(() => email.value + email.value); const e3 = new Environment({ doubled }); email.value = "ab"; check("computed unwraps too", evaluate("doubled", e3) == "abab"); }
// errors and warnings
warnings.length = 0; check("unknown name: undefined with a warning", evaluate("nope", env) === undefined && warnings[0]?.includes('"nope" isn\'t defined'), warnings[0]);
{ let message = ""; try { evaluate("serverError.length", env); } catch(e) { message = e.message; } check("member of null throws with position", message.includes(`Can't read "length" of null`), message); }
{ let message = ""; try { evaluate("submit()", env); } catch(e) { message = e.message; } check("calling a non-function throws with position (calls run since R5)", message == "submit isn't a function (at 1).", message); }
check("window isn't reachable", evaluate("window", env) === undefined && evaluate("document", env) === undefined);
// every read-only expression in App.ts and TextField
const fs = await import("node:fs");
const tpl = f => fs.readFileSync(new URL(`./fixtures/${f.split("/").pop()}.ts`, import.meta.url), "utf8").match(/\/\* HTML \*\/\s*`([\s\S]*?)`/)[1];
const values = []; const walk = ns => { for(const n of ns) { if(n.type == "interpolation") values.push(["{{}}", n.value.node]); if(n.parameters) for(const p of n.parameters) if(p.type == "directive" && p.value && p.name != "on" && p.name != "model") values.push([p.name + ":" + p.argument, p.value.node]); if(n.children) walk(n.children); } };
walk(TemplateParser.exec(tpl("views/SignIn")).nodes); walk(TemplateParser.exec(tpl("components/TextField")).nodes); walk(TemplateParser.exec(tpl("components/Button")).nodes);
warnings.length = 0; const out = values.map(([where, node]) => { try { return `${where} ${node.source} = ${JSON.stringify(Evaluator.exec(node, env))}`; } catch(e) { return `${where} ${node.source} -> ${e.message}`; } });
console.log(out.join("\n")); check("all template expressions (except handlers and m-model) evaluate", out.every(l => !l.includes(" -> ")), `${out.length} expressions; warnings for: ${warnings.map(w => w.match(/"(\w+)"/)[1]).join(", ")}`);
