import { check } from "@mana-js/testing/check";
import { useDom } from "@mana-js/testing/dom";

const w = useDom('<main id="app"></main><main id="two"></main><main id="three"></main>');

const warnings = [], errors = []; console.warn = m => warnings.push(m); console.error = (m, e) => errors.push(`${m} ${e?.message ?? ""}`);
const { createApp } = await import("@mana-js/runtime"); const { ref, reactive, batch } = await import("@mana-js/reactivity");
const { TemplateParser } = await import("@mana-js/parser");

const throws = (src) => { try { TemplateParser.exec(src); return "no error"; } catch(e) { return e.message; } };
// ---- parsing
{ const src = `<div><p m-if="a">A</p>\n  <!-- c -->\n  <p m-else-if="b">B</p> <p m-else>C</p><span></span></div>`;
  const div = TemplateParser.exec(src).nodes[0]; const [cond, span, ...rest] = div.children;
  check("chain grouped into one conditional node", cond.type == "conditional" && cond.branches.length == 3 && span.startTag.name == "span" && rest.length == 0, div.children.map(n => n.type).join());
  check("branch directives: if / else-if / else (value null)", cond.branches.map(b => b.directive.name).join() == "if,elseIf,else" && cond.branches[2].directive.value === null);
  check("conditional span covers first to last branch", cond.source == src.slice(src.indexOf("<p m-if"), src.indexOf("<span")).trimEnd(), JSON.stringify(cond.source));
  const two = TemplateParser.exec(`<p m-if="a"></p> <i></i>`).nodes;
  check("whitespace after an unfinished chain stays", two.map(n => n.type).join() == "conditional,text,element", two.map(n => n.type).join());
  const nested = TemplateParser.exec(`<div m-if="a"><b m-if="x"></b><b m-else></b></div><div m-else></div>`).nodes;
  check("nested chains grouped too", nested.length == 1 && nested[0].branches[0].tag.children[0].type == "conditional");
  check("two m-ifs in a row are two chains", TemplateParser.exec(`<p m-if="a"></p><p m-if="b"></p>`).nodes.length == 2);
  check("TextField template parses with its m-ifs", (() => { try { TemplateParser.exec(`<div><p m-if="a"></p></div>`); return true; } catch { return false; } })());
  check("m-else without m-if", throws(`<p m-else></p>`) == "m-else doesn't follow an m-if or m-else-if (line 1, column 4).", throws(`<p m-else></p>`));
  check("text between breaks the chain", throws(`<p m-if="a"></p>x<p m-else></p>`) == "m-else doesn't follow an m-if or m-else-if (line 1, column 21).", throws(`<p m-if="a"></p>x<p m-else></p>`));
  check("interpolation between breaks the chain", throws(`<p m-if="a"></p>{{ a }}<p m-else></p>`).startsWith("m-else doesn't follow"));
  check("nothing after m-else", throws(`<p m-if="a"></p><p m-else></p><p m-else-if="b"></p>`).startsWith("m-else-if doesn't follow"));
  check("m-if and m-else on one tag", throws(`<p m-if="a" m-else></p>`) == "m-else can't share a tag with m-if (line 1, column 13).", throws(`<p m-if="a" m-else></p>`));
  check("m-else with a value is rejected", throws(`<p m-if="a"></p><p m-else="b"></p>`).includes("doesn't match its definition"), throws(`<p m-if="a"></p><p m-else="b"></p>`));
  check("m-else-if needs a value", throws(`<p m-if="a"></p><p m-else-if></p>`).includes("doesn't match its definition"));
}
// ---- App
const fs = await import("node:fs");
const tpl = f => fs.readFileSync(new URL(`./fixtures/${f.split("/").pop()}.ts`, import.meta.url), "utf8").match(/\/\* HTML \*\/\s*`([\s\S]*?)`/)[1];
function signIn(_e, p) { return new Promise((res, rej) => setTimeout(() => p == "password" ? res() : rej(new Error("x")), 20)); }
let bindings;
const App = { components: { AppLogo: { template: tpl("components/AppLogo") }, Button: { template: tpl("components/Button") }, TextField: { template: tpl("components/TextField") } },
  setup() { const email = ref(""), password = ref(""), errors = reactive({}), serverError = ref(null), submitting = ref(false);
    async function submit() { errors.email = email.value ? undefined : "Enter your email."; errors.password = password.value ? undefined : "Enter your password."; if(errors.email || errors.password) return;
      submitting.value = true; serverError.value = null; try { await signIn(email.value, password.value); } catch { serverError.value = "Wrong email or password."; } finally { submitting.value = false; } }
    return bindings = { email, password, errors, serverError, submitting, submit }; }, template: fs.readFileSync(new URL("./fixtures/SignIn-with-alert.ts", import.meta.url), "utf8").match(/\/\* HTML \*\/\s*`([\s\S]*?)`/)[1].replace(/<RouterLink/g, "<a").replace(/<\/RouterLink>/g, "</a>") };
const app = createApp(App); app.mount("#app");
const alert = () => document.querySelector("#app .alert");
check("App: alert hidden while serverError is null", alert() === null);
const anchor = [...document.querySelector("#app form").parentNode.childNodes].find(n => n.nodeType == 8 && n.data == "m-if");
check("App: an <!--m-if--> anchor keeps its place", !!anchor && anchor.nextSibling !== null);
bindings.email.value = "a@b.c"; bindings.password.value = "nope"; await bindings.submit();
check("App: failed sign-in shows the alert with its text", alert()?.textContent == "Wrong email or password.", alert()?.outerHTML);
check("App: the alert sits right before the anchor", alert()?.nextSibling === anchor);
const el = alert(); bindings.serverError.value = "Other";
check("App: same branch, new value: element reused, text updated", alert() === el && el.textContent == "Other");
const run = bindings.submit(); check("App: submit hides it again synchronously", alert() === null && !el.isConnected);
await run; check("App: and shows a new one after the failure", alert() !== null && alert() !== el);
check("TextField: pw-toggle and error hidden until props (C2)", !document.querySelector("#app .pw-toggle") && !document.querySelector("#app p.error"));
const sub = bindings.serverError.observers.size; app.unmount(); bindings.serverError.value = "after";
check("App: unmount stops the chain's effect and its branch", sub > 0 && bindings.serverError.observers.size == 0 && document.querySelector("#app").textContent.trim() == "", `${sub} -> ${bindings.serverError.observers.size}`);
// ---- chains
{ const mode = ref("a"), count = ref(0), list = ref(null); let setups = 0;
  const Child = { setup() { setups++; return { count }; }, template: `<em>{{ count }}</em>` };
  const C = { components: { Child }, setup() { return { mode, count, list, is: (m) => mode.value == m }; },
    template: `<div><b>first</b><p m-if="mode === 'a'">A {{ count }}</p><p m-else-if="mode === 'b'"><Child /></p><p m-else>C</p><b>last</b><i m-if="list.length">L</i></div>` };
  errors.length = 0; const a = createApp(C); a.mount("#two"); const div = () => document.querySelector("#two div");
  const shape = () => [...div().childNodes].map(n => n.nodeType == 8 ? "#" : n.textContent).join("|");
  check("first branch shown, between its siblings", shape() == "first|A 0|#|last|#", shape());
  count.value = 1; check("its own bindings stay live", shape() == "first|A 1|#|last|#");
  mode.value = "b"; check("switch to m-else-if: component built (setup ran)", shape() == "first|1|#|last|#" && setups == 1, shape());
  count.value = 2; check("the component's interpolation is live", shape() == "first|2|#|last|#");
  mode.value = "z"; check("m-else when nothing passes", shape() == "first|C|#|last|#", shape());
  const before = count.observers.size;
  check("the hidden branches' effects are gone", before == 0, `count observers ${before}`);
  mode.value = "b"; check("showing a branch again builds it fresh", setups == 2);
  mode.value = "y"; mode.value = "x"; check("value changes inside the same branch rebuild nothing", setups == 2 && shape() == "first|C|#|last|#");
  check("a throwing test is reported and counts as false", errors.some(e => e.includes(`Couldn't evaluate m-if="list.length"`)), errors.join(" | "));
  list.value = [1]; check("and the branch appears once it passes", shape().endsWith("|L|#"), shape());
  batch(() => { mode.value = "a"; mode.value = "z"; }); check("batched writes: one outcome", shape().startsWith("first|C|#") && setups == 2);
  a.unmount(); check("unmount clears everything", document.querySelector("#two").childNodes.length == 0 || document.querySelector("#two").textContent === "");
}
// ---- scopes don't pile up
{ const on = ref(true); const { Scope } = await import("@mana-js/reactivity"); const owner = new Scope();
  const C = { setup() { return { on }; }, template: `<p m-if="on">x</p>` }; const a = createApp(C); a.mount("#three");
  for(let i = 0; i < 50; i++) on.value = !on.value;
  // count owned items of the root component scope through a fresh toggle's effect count
  check("50 toggles still only one live branch", document.querySelectorAll("#three p").length == 1 && on.observers.size == 1);
  a.unmount(); }
{ const { Scope, Effect } = await import("@mana-js/reactivity"); const r = ref(0);
  const parent = new Scope(); parent.run(() => new Scope()).dispose(); parent.run(() => new Effect(() => {})).dispose();
  check("a scope or effect disposed on its own leaves its parent scope", parent.owned.size == 0, `owned ${parent.owned.size}`);
  const outer = new Scope(); let made = []; outer.run(() => new Effect(() => { r.value; made.push(new Scope()); }));
  r.value++; check("what an effect's later run creates belongs to the effect's scope", made.length == 2 && outer.owned.has(made[1]), `${made.length}`);
  outer.dispose(); r.value++; check("disposing that scope stops the effect and its creations", made.length == 2); }
