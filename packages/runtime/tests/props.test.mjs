import { check } from "@mana-js/testing/check";
import { useDom } from "@mana-js/testing/dom";

const w = useDom('<main id="app"></main><main id="two"></main>');

const warnings = [], errors = []; console.warn = m => warnings.push(m); console.error = (m, e) => errors.push(`${m} ${e?.message ?? ""}`);
const { createApp } = await import("@mana-js/runtime"); const { ref, reactive, computed, effect } = await import("@mana-js/reactivity");
const RouterLinkStub = { props: { to: { type: String } }, template: `<a :href="to"><slot></slot></a>` }; const linked = C => createApp(C).component("RouterLink", RouterLinkStub);

const fire = (el, type = "click") => { const e = new w.Event(type, { bubbles: true, cancelable: true }); el.dispatchEvent(e); return e; };
const fs = await import("node:fs");
const { default: Button } = await import("./fixtures/Button.ts");
const { default: TextField } = await import("./fixtures/TextField.ts");
const { default: AppLogo } = await import("./fixtures/AppLogo.ts");
const appTemplate = fs.readFileSync(new URL("./fixtures/SignIn.ts", import.meta.url), "utf8").match(/\/\* HTML \*\/\s*`([\s\S]*?)`/)[1];
// ---- the sign-in page with the real components
let bindings;
function signIn(_e, p) { return new Promise((res, rej) => setTimeout(() => p == "password" ? res() : rej(new Error("x")), 20)); }
const App = { components: { AppLogo, Button, TextField },
  setup() { const email = ref(""), password = ref(""), errors = reactive({}), serverError = ref(null), submitting = ref(false);
    async function submit() { errors.email = email.value ? undefined : "Enter your email."; errors.password = password.value ? undefined : "Enter your password."; if(errors.email || errors.password) return;
      submitting.value = true; serverError.value = null; try { await signIn(email.value, password.value); } catch { serverError.value = "Wrong email or password."; } finally { submitting.value = false; } }
    return bindings = { email, password, errors, serverError, submitting, submit }; }, template: appTemplate };
warnings.length = 0; const app = linked(App); app.mount("#app");
const $ = s => document.querySelector("#app " + s), $$ = s => [...document.querySelectorAll("#app " + s)];
check("no warnings: every name the templates use is now defined", warnings.length == 0, warnings.join(" | "));
const [emailInput, passwordInput] = $$("input");
check("TextField: label text and :for from props", $$("label").map(l => `${l.getAttribute("for")}=${l.textContent}`).join() == "login-email=Email,login-password=Password", $$("label").map(l => l.outerHTML).join());
check("TextField: the input's id, name, type, autocomplete, placeholder", emailInput.id == "login-email" && emailInput.name == "email" && emailInput.type == "email" && emailInput.getAttribute("autocomplete") == "email" && emailInput.placeholder == "name@company.com", emailInput.outerHTML);
check("TextField: spellcheck and aria from props", emailInput.getAttribute("spellcheck") == "false" && emailInput.getAttribute("aria-describedby") == "login-email-error" && emailInput.getAttribute("aria-invalid") == "false");
check("TextField: a placeholder that isn't passed leaves no attribute", !passwordInput.hasAttribute("placeholder"));
check("TextField: only the password field has the toggle and the pw class", $$(".pw-toggle").length == 1 && $$(".pw").length == 1 && passwordInput.closest(".pw") != null);
const toggle = $(".pw-toggle");
check("TextField: toggle starts as Show", toggle.textContent == "Show" && toggle.getAttribute("aria-pressed") == "false" && toggle.getAttribute("aria-label") == "Show password");
fire(toggle); check("TextField: clicking it reveals the password (its own state)", passwordInput.type == "text" && toggle.textContent == "Hide" && toggle.getAttribute("aria-pressed") == "true", passwordInput.outerHTML);
fire(toggle); check("TextField: and hides it again", passwordInput.type == "password" && toggle.textContent == "Show");
const button = $(".btn");
check("Button: type, label and disabled from props", button.type == "submit" && button.textContent == "Sign in" && !button.disabled, button.outerHTML);
check("no errors shown yet", $$("p.error").length == 0);
fire($("form"), "submit");
check("submitting empty shows both field errors (:error is live)", $$("p.error").map(p => `${p.id}:${p.textContent}`).join() == "login-email-error:Enter your email.,login-password-error:Enter your password.", $$("p.error").map(p => p.outerHTML).join());
check("and marks both inputs invalid", emailInput.getAttribute("aria-invalid") == "true" && passwordInput.getAttribute("aria-invalid") == "true");
bindings.email.value = "a@b.c"; bindings.password.value = "nope"; fire($("form"), "submit");
check("a valid submit clears the errors", $$("p.error").length == 0 && emailInput.getAttribute("aria-invalid") == "false");
check("Button: label and disabled follow submitting", button.textContent == "Signing in…" && button.disabled, button.outerHTML);
await new Promise(r => setTimeout(r, 40));
check("Button: back after the failed sign-in", button.textContent == "Sign in" && !button.disabled);
const observers = bindings.submitting.observers.size; app.unmount();
check("unmount disposes the effects keeping props live", observers > 0 && bindings.submitting.observers.size == 0 && bindings.errors.email === undefined, `${observers} -> ${bindings.submitting.observers.size}`);
// ---- prop rules
{ let seen; const flag = ref(true), list = ref(null), name = ref("x");
  const Child = { props: { flag: { type: Boolean }, count: { type: Number }, items: { type: Array, default: () => [] }, onPick: { type: Function, default: () => "default fn" }, either: { type: [String, Boolean] }, placeholderText: { type: String }, need: { type: String, required: true }, shadow: { type: String } },
    setup(props) { seen = props; const upper = computed(() => String(props.placeholderText).toUpperCase()); return { upper, shadow: "from setup" }; },
    template: `<p>{{ flag }}|{{ count }}|{{ items.length }}|{{ onPick() }}|{{ either }}|{{ upper }}|{{ shadow }}</p>` };
  const C = { components: { Child }, setup() { return { flag, name }; },
    template: `<div><Child flag count="3" placeholder-text="hi" either shadow="from tag" :need="name" /><Child :flag="flag" :placeholder-text="name" need="n" /><Child /></div>` };
  warnings.length = 0; errors.length = 0; const a = createApp(C); a.mount("#two");
  const ps = () => [...document.querySelectorAll("#two p")].map(p => p.textContent);
  check("bare Boolean attribute is true; [String, Boolean] keeps \"\" as a string; kebab-case attribute reaches the camelCase prop; setup's binding shadows a prop", ps()[0] == 'true|3|0|default fn||HI|from setup', ps()[0]);
  check("a String-typed value for a Number prop warns", warnings.some(w => w.includes(`The prop "count" expects Number, but got the string "3".`)), warnings.join(" | "));
  check("a Boolean prop that isn't passed is false; a default factory runs", ps()[2].startsWith("false||0|default fn"), ps()[2]);
  check("a missing required prop warns", warnings.some(w => w.includes(`The required prop "need" is missing.`)));
  check("an undeclared attribute is ignored for now (C10)", !warnings.some(w => w.includes("undeclared")));
  flag.value = false; check(":flag is live", ps()[1].startsWith("false|"), ps()[1]);
  name.value = "yo"; check(":placeholder-text is live, and so is a computed in setup that reads it", ps()[1].includes("|YO|"), ps()[1]);
  let threw = ""; try { seen.need = "z"; } catch(e) { threw = e.constructor.name; } check("props can't be assigned in setup", threw == "TypeError" && seen.need === undefined);
  check("props can't gain keys", Object.isFrozen(seen));
  a.unmount();
  const B = { props: { label: { type: String } }, template: `<button @click="label = 'x'">{{ label }}</button>` };
  const D = { components: { B }, template: `<B label="a" />` }; errors.length = 0; const d = createApp(D); d.mount("#two");
  fire(document.querySelector("#two button")); check("assigning a prop in the template is reported", errors.some(e => e.includes(`Can't assign to "label": props are read-only`)) && document.querySelector("#two button").textContent == "a", errors.join(" | "));
  d.unmount(); }
