import { check } from "@mana-js/testing/check";
import { useDom } from "@mana-js/testing/dom";

const w = useDom('<main id="app"></main><main id="two"></main>');

const warnings = [], errors = []; console.warn = m => warnings.push(m); console.error = (m, e) => errors.push(`${m} ${e?.message ?? ""}`);
const { createApp, defineComponent } = await import("@mana-js/runtime"); const { ref, reactive } = await import("@mana-js/reactivity");
const RouterLinkStub = { props: { to: { type: String } }, template: `<a :href="to"><slot></slot></a>` }; const linked = C => createApp(C).component("RouterLink", RouterLinkStub);

const fire = (el, type) => el.dispatchEvent(new w.Event(type, { bubbles: true }));
const type = (el, text, event = "input") => { el.value = text; fire(el, event); };
const click = el => { el.checked = el.type == "radio" ? true : !el.checked; fire(el, "change"); };
// ---- native controls (R8)
{ const text = ref("hi"), lazy = ref(""), trimmed = ref(""), num = ref(""), both = ref(""), area = ref("a"), agree = ref(false), picks = ref(["b"]), set = ref(new Set()), pick = ref("y"), one = ref("2"), many = ref(["1", "3"]), form = reactive({ name: "" }), kind = ref("text"), dyn = ref(""), plain = "p";
  const C = { setup() { return { text, lazy, trimmed, num, both, area, agree, picks, set, pick, one, many, form, kind, dyn, plain }; },
    template: `<div>
      <input id="text" m-model="text"><input id="lazy" m-model.lazy="lazy"><input id="trim" m-model.trim="trimmed"><input id="num" m-model.number="num"><input id="both" m-model.trim.number="both">
      <textarea id="area" m-model="area"></textarea>
      <input id="agree" type="checkbox" m-model="agree">
      <input id="pa" type="checkbox" value="a" m-model="picks"><input id="pb" type="checkbox" value="b" m-model="picks">
      <input id="sa" type="checkbox" value="a" m-model="set">
      <input id="rx" type="radio" name="r" value="x" m-model="pick"><input id="ry" type="radio" name="r" value="y" m-model="pick">
      <select id="one" m-model="one"><option value="1">One</option><option value="2">Two</option></select>
      <select id="many" multiple m-model="many"><option value="1">1</option><option value="2">2</option><option value="3">3</option></select>
      <input id="member" m-model="form.name">
      <input id="dyn" :type="kind" value="on" m-model="dyn">
      <input id="plain" m-model="plain">
    </div>` };
  errors.length = 0; const a = createApp(C); a.mount("#app"); const $ = id => document.getElementById(id);
  check("text: shows the ref", $("text").value == "hi");
  type($("text"), "hello"); check("text: typing writes the ref", text.value == "hello");
  text.value = "set"; check("text: the ref writes the input", $("text").value == "set");
  type($("lazy"), "x"); check(".lazy: input doesn't write", lazy.value === ""); fire($("lazy"), "change"); check(".lazy: change does", lazy.value == "x");
  type($("trim"), "  pad  "); check(".trim", trimmed.value == "pad", JSON.stringify(trimmed.value));
  type($("num"), "4.5"); check(".number: numeric text becomes a number", num.value === 4.5); type($("num"), "abc"); check(".number: other text stays text", num.value === "abc");
  type($("both"), " 7 "); check(".trim.number", both.value === 7, JSON.stringify(both.value));
  check("textarea shows the ref", $("area").value == "a"); type($("area"), "multi\nline"); check("textarea writes it", area.value == "multi\nline");
  const t = $("text"); fire(t, "compositionstart"); type(t, "に"); check("composing: input waits", text.value == "set"); fire(t, "compositionend"); check("composition end writes", text.value == "に");
  check("checkbox: false", !$("agree").checked); click($("agree")); check("checkbox: checking writes true", agree.value === true); agree.value = false; check("checkbox: the ref unchecks it", !$("agree").checked);
  check("checkbox array: membership", !$("pa").checked && $("pb").checked);
  const before = picks.value; click($("pa")); check("checkbox array: checking adds, as a new array", picks.value.join() == "b,a" && picks.value !== before, picks.value.join());
  click($("pb")); check("checkbox array: unchecking removes", picks.value.join() == "a");
  click($("sa")); check("checkbox Set: adds", set.value instanceof Set && set.value.has("a"));
  check("radio: the matching one is checked", $("ry").checked && !$("rx").checked); click($("rx")); check("radio: choosing writes its value", pick.value == "x"); pick.value = "y"; check("radio: the ref switches it", $("ry").checked && !$("rx").checked);
  check("select: shows the ref (options exist by then)", $("one").value == "2"); $("one").value = "1"; fire($("one"), "change"); check("select: choosing writes", one.value == "1");
  check("select multiple: shows the array", [...$("many").selectedOptions].map(o => o.value).join() == "1,3");
  $("many").options[1].selected = true; fire($("many"), "change"); check("select multiple: writes an array", many.value.join() == "1,2,3");
  type($("member"), "zed"); check("a member target writes through the reactive object", form.name == "zed");
  type($("dyn"), "typed"); check("dynamic :type text", dyn.value == "typed");
  kind.value = "checkbox"; dyn.value = false; click($("dyn")); check("…switched to checkbox, it acts as one", dyn.value === true && $("dyn").type == "checkbox", JSON.stringify(dyn.value));
  type($("plain"), "q"); check("a non-ref target is reported", errors.some(e => e.includes(`Couldn't update m-model="plain"`) && e.includes("only a ref")), errors.join(" | "));
  const textInput = $("text"); a.unmount(); type(textInput, "after"); check("unmount removes the listeners", text.value == "に"); }
// ---- components (C4)
{ const name = ref("ann"), title = ref("T");
  const Field = defineComponent({ props: { modelValue: { type: String, default: "" }, title: { type: String }, other: { type: String } }, template: `<input class="v" m-model="modelValue"><input class="t" m-model="title"><input class="o" m-model="other">` });
  let childProps; const Setter = { props: { modelValue: {} }, setup(props) { childProps = props; return {}; }, template: `<i></i>` };
  const Bare = { template: `<b></b>` };
  const C = { components: { Field, Setter, Bare }, setup() { return { name, title }; }, template: `<div><Field m-model="name" m-model:title="title" other="o" /><Setter m-model="name" /><Bare m-model="name" /></div>` };
  warnings.length = 0; errors.length = 0; const a = createApp(C); a.mount("#two"); const $ = s => document.querySelector("#two " + s);
  check("the child's input shows the parent's value", $(".v").value == "ann");
  type($(".v"), "bea"); check("typing in the child writes the parent's ref", name.value == "bea");
  name.value = "cy"; check("the parent's ref writes the child's input", $(".v").value == "cy");
  type($(".t"), "New"); check("m-model:title links the title prop", title.value == "New");
  childProps.modelValue = "from setup"; check("writing the prop in setup() writes the parent too", name.value == "from setup" && $(".v").value == "from setup");
  type($(".o"), "x"); check("other props stay read-only", errors.some(e => e.includes(`Can't assign to "other": props are read-only`)), errors.join(" | "));
  check("m-model on a component without the prop warns", warnings.some(w => w.includes(`m-model="name" needs the component to declare a "modelValue" prop`)), warnings.join(" | "));
  a.unmount(); }
// ---- the sign-in page
{ const fs = await import("node:fs"); const { default: Button } = await import("./fixtures/Button.ts"); const { default: TextField } = await import("./fixtures/TextField.ts"); const { default: AppLogo } = await import("./fixtures/AppLogo.ts");
  const appTemplate = fs.readFileSync(new URL("./fixtures/SignIn.ts", import.meta.url), "utf8").match(/\/\* HTML \*\/\s*`([\s\S]*?)`/)[1];
  let bindings; function signIn(_e, p) { return new Promise((res, rej) => setTimeout(() => p == "password" ? res() : rej(new Error("x")), 20)); }
  const App = { components: { AppLogo, Button, TextField },
    setup() { const email = ref(""), password = ref(""), errors = reactive({}), serverError = ref(null), submitting = ref(false);
      async function submit() { errors.email = email.value ? undefined : "Enter your email."; errors.password = password.value ? undefined : "Enter your password."; if(errors.email || errors.password) return;
        submitting.value = true; serverError.value = null; try { await signIn(email.value, password.value); } catch { serverError.value = "Wrong email or password."; } finally { submitting.value = false; } }
      return bindings = { email, password, errors, serverError, submitting, submit }; }, template: appTemplate };
  warnings.length = 0; errors.length = 0; const app = linked(App); app.mount("#app");
  const [email, password] = document.querySelectorAll("#app input");
  type(email, "me@ledger.app"); type(password, "password");
  check("App: typing in the TextFields fills email and password", bindings.email.value == "me@ledger.app" && bindings.password.value == "password");
  fire(document.querySelector("#app .pw-toggle"), "click"); check("App: revealing keeps the typed password", password.type == "text" && password.value == "password");
  fire(document.querySelector("#app form"), "submit"); check("App: submit passes validation and signs in", document.querySelectorAll("#app p.error").length == 0 && bindings.submitting.value);
  await new Promise(r => setTimeout(r, 40)); check("App: the right password signs in (no alert)", !document.querySelector("#app .alert") && !bindings.submitting.value);
  bindings.email.value = ""; check("App: clearing email in setup clears the field", email.value === "");
  check("App: no warnings or errors", warnings.length == 0 && errors.length == 0, [...warnings, ...errors].join(" | "));
  app.unmount(); }
