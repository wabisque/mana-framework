import { check } from "@mana-js/testing/check";
import { useDom } from "@mana-js/testing/dom";

const w = useDom('<main id="app"></main><main id="two"></main>');

const warnings = [], errors = []; console.warn = m => warnings.push(m); console.error = (m, e) => errors.push(`${m} ${e?.message ?? ""}`);
const { createApp } = await import("@mana-js/runtime"); const { ref, reactive, batch } = await import("@mana-js/reactivity");

const fs = await import("node:fs");
const tpl = f => fs.readFileSync(new URL(`./fixtures/${f.split("/").pop()}.ts`, import.meta.url), "utf8").match(/\/\* HTML \*\/\s*`([\s\S]*?)`/)[1];
function signIn(_e, p) { return new Promise((res, rej) => setTimeout(() => p == "password" ? res() : rej(new Error("x")), 20)); }
let bindings;
const App = { components: { AppLogo: { template: tpl("components/AppLogo") }, Button: { template: tpl("components/Button") }, TextField: { template: tpl("components/TextField") } },
  setup() { const email = ref(""), password = ref(""), errors = reactive({}), serverError = ref(null), submitting = ref(false);
    async function submit() { errors.email = email.value ? undefined : "Enter your email."; errors.password = password.value ? undefined : "Enter your password."; if(errors.email || errors.password) return;
      submitting.value = true; serverError.value = null; try { await signIn(email.value, password.value); } catch { serverError.value = "Wrong email or password."; } finally { submitting.value = false; } }
    return bindings = { email, password, errors, serverError, submitting, submit }; }, template: tpl("views/SignIn") };
const app = createApp(App); app.mount("#app");
const form = () => document.querySelector("form");
check("App: form starts without is-submitting", form().getAttribute("class") === null || form().className === "", JSON.stringify(form().getAttribute("class")));
check("App: aria-busy reads \"false\" (aria-* aren't boolean attributes)", form().getAttribute("aria-busy") === "false");
check("App: static novalidate kept", form().hasAttribute("novalidate"));
bindings.submitting.value = true;
check("App: class toggles on", form().className == "is-submitting", form().className);
check("App: aria-busy becomes \"true\"", form().getAttribute("aria-busy") === "true");
bindings.email.value = "a@b.c"; bindings.password.value = "nope"; const run = bindings.submit();
check("App: submit sets submitting synchronously", form().className == "is-submitting");
await run; check("App: and clears it after the failed sign-in", form().className === "" && form().getAttribute("aria-busy") === "false", JSON.stringify(form().className));
const tf = document.querySelector("input"); check("TextField: :id etc. warn and are absent until props (id undefined -> removed)", !tf.hasAttribute("id") && tf.getAttribute("aria-describedby") == "undefined-error", tf.outerHTML);
check("TextField: :spellcheck false -> \"false\" (not boolean)", tf.getAttribute("spellcheck") == "false");
check("TextField: :aria-invalid=\"!!error\" -> \"false\"", tf.getAttribute("aria-invalid") == "false");
check("TextField: :class with no truthy keys leaves no class attribute", !document.querySelector(".label-row + div").hasAttribute("class"), document.querySelector(".label-row + div").outerHTML);
check("Button: static class kept, :disabled undefined -> absent", document.querySelector(".btn").className == "btn primary" && !document.querySelector(".btn").hasAttribute("disabled"));
const obs = bindings.submitting.observers.size; app.unmount(); bindings.submitting.value = true;
check("unmount disposes the attribute effects", obs > 0 && bindings.submitting.observers.size == 0, `${obs} -> ${bindings.submitting.observers.size}`);
// rules
{ const on = ref(false), cls = reactive({ a: true, b: false }), title = ref("hi"), val = ref("x"), list = ref(null), arr = ref(["p", { q: true }, ["r"]]);
  const C = { setup() { return { on, cls, title, val, list, arr, zero: 0 }; }, template: `<div><button class="base" :class="cls" :disabled="on" :title="title" :hidden="on"></button><input :value="val" :checked="on"><span :class="arr" :data-x="list.length"></span><i :class="'  s t '"></i><b m-bind="cls"></b><u :foo="zero" :bar="''"></u></div>` };
  warnings.length = 0; errors.length = 0; const a = createApp(C); a.mount("#two");
  const b = document.querySelector("#two button"), i = document.querySelector("#two input"), s = document.querySelector("#two span");
  check("static + object class merge", b.className == "base a", b.className);
  cls.b = true; check("reactive class object updates (existing key)", b.className == "base a b", b.className);
  cls.c = 1; check("reactive class object updates (new key)", b.className == "base a b c", b.className);
  check("disabled=false -> absent", !b.hasAttribute("disabled"));
  on.value = true; check("disabled=true -> present as \"\"", b.getAttribute("disabled") === "" && b.getAttribute("hidden") === "");
  check("checked set as a property", i.checked === true); on.value = false; check("checked=false property", i.checked === false);
  check("value as property", i.value == "x"); i.value = "typed"; val.value = "y"; check("value property follows the ref", i.value == "y");
  val.value = null; check("value null -> empty string", i.value === "");
  title.value = null; check("null removes the attribute", !b.hasAttribute("title")); title.value = "back"; check("and it comes back", b.getAttribute("title") == "back");
  check("array class (strings, objects, nested)", s.className == "p q r", s.className);
  check("string class trimmed", document.querySelector("#two i").getAttribute("class") == "s t", document.querySelector("#two i").getAttribute("class"));
  check("throwing expression reported, attribute absent", !s.hasAttribute("data-x") && errors.some(e => e.includes("Couldn't evaluate :data-x=\"list.length\"")), errors.join(" | "));
  list.value = [1, 2]; check("and recovers when the value is fixed", s.getAttribute("data-x") == "2");
  check("spread m-bind puts the object's keys on the element (supported since the loose ends)", document.querySelector("#two b").getAttribute("a") == "true", document.querySelector("#two b").outerHTML);
  const u = document.querySelector("#two u"); check("0 -> \"0\", '' -> \"\"", u.getAttribute("foo") == "0" && u.getAttribute("bar") === "");
  let runs = 0; const t2 = ref("a"); const D = { setup() { return { t2, count: () => runs++ }; }, template: `<p :title="t2"></p>` };
  batch(() => { cls.a = false; cls.a = true; }); check("batched writes", b.className == "base a b c");
  a.unmount(); }
