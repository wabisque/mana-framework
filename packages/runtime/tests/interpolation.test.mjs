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
    return bindings = { email, password, errors, serverError, submitting, submit }; }, template: fs.readFileSync(new URL("./fixtures/SignIn-with-alert.ts", import.meta.url), "utf8").match(/\/\* HTML \*\/\s*`([\s\S]*?)`/)[1].replace(/<RouterLink/g, "<a").replace(/<\/RouterLink>/g, "</a>") };
const app = createApp(App); app.mount("#app");
const alert = () => document.querySelector(".alert")?.textContent ?? "";
check("{{ serverError }} starts empty (null shows as nothing)", alert() === "", JSON.stringify(alert()));
bindings.serverError.value = "Wrong email or password."; check("setting the ref updates the text at once", alert() == "Wrong email or password.");
bindings.email.value = "a@b.c"; bindings.password.value = "nope"; const run = bindings.submit(); check("submit clears it synchronously", alert() === "");
await run; check("and the failed sign-in fills it again", alert() == "Wrong email or password.");
const node = document.querySelector(".alert").firstChild; bindings.serverError.value = "Again"; check("the same text node is updated, not replaced", document.querySelector(".alert").firstChild === node);
check("TextField's pw-toggle (and its {{ }}) is hidden by m-if until props (C2)", document.querySelector(".pw-toggle") === null);
check("Button's {{ label }} is empty until props (C2)", document.querySelector(".btn").textContent === "");
console.log("   warnings:", [...new Set(warnings.map(w => w.match(/"(\w+)"/)?.[1]))].join(", "));
const sub = bindings.serverError.observers.size; app.unmount(); bindings.serverError.value = "after";
check("unmounting stops both effects (m-if test, interpolation)", sub == 2 && bindings.serverError.observers.size == 0, `observers ${sub} -> ${bindings.serverError.observers.size}`);
// display rules and errors
{ const value = ref(0); const o = reactive({ a: 1 }); const list = ref(null); const when = new Date(0);
  const C = { setup() { return { value, o, when, list, missing: undefined }; }, template: `<p>{{ value }}|{{ o }}|{{ missing }}|{{ when }}|{{ list.length }}|{{ 'a' + value }}</p>` };
  errors.length = 0; const a = createApp(C); a.mount("#two"); const text = () => document.querySelector("#two p").textContent;
  check("numbers, objects (JSON), undefined, Date (its own toString)", text().startsWith("0|{\n  \"a\": 1\n}||" + String(when) + "||a0"), JSON.stringify(text()));
  check("a throwing expression is reported and shows nothing", errors.length == 1 && errors[0].includes("Couldn't evaluate {{ list.length }}") && errors[0].includes(`Can't read "length" of null`), errors[0]);
  o.b = 2; check("a reactive object's text follows new keys", text().includes('"b": 2'));
  batch(() => { value.value = 1; value.value = 2; }); check("batched writes", text().includes("|a2"));
  a.unmount(); }
