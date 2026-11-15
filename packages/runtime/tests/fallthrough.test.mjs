import { check } from "@mana-js/testing/check";
import { useDom } from "@mana-js/testing/dom";

const w = useDom('<main id="app"></main>');

const warnings = [], errors = []; console.warn = m => warnings.push(m); console.error = (m, e) => errors.push(`${m} ${e?.message ?? ""}`);
const origLog = console.log; console.log = (...a) => { if(typeof a[0] == "string") origLog(...a); };
const { createApp } = await import("@mana-js/runtime"); const { ref } = await import("@mana-js/reactivity");
const RouterLinkStub = { props: { to: { type: String } }, template: `<a :href="to"><slot></slot></a>` }; const linked = C => createApp(C).component("RouterLink", RouterLinkStub);

const fire = (el, type = "click") => el.dispatchEvent(new w.Event(type, { bubbles: true, cancelable: true }));
const mount = (C) => { warnings.length = 0; errors.length = 0; const app = linked(C); app.mount("#app"); return app; };
const $ = s => document.querySelector("#app " + s);
// element root
{ const label = ref("Close"), on = ref(true), clicks = [];
  const Btn = { props: { kind: { type: String, default: "plain" } }, setup() { return { inner: ref("inner") }; },
    template: `\n  <!-- a button -->\n  <button class="btn" :class="'btn-' + kind" title="own" :data-x="inner" style="color: red" type="button" @click="$event.target.dataset.own = 'yes'">x</button>\n` };
  const C = { components: { Btn }, setup() { return { label, on, clicks, note: e => clicks.push(e.type) }; },
    template: `<Btn kind="primary" id="close" class="wide" :class="{ on }" :aria-label="label" title="theirs" style="margin: 0" :data-x="'outer'" @click="note" />` };
  const app = mount(C); const b = $("button");
  check("undeclared attributes land on the root", b.id == "close" && b.getAttribute("aria-label") == "Close", b.outerHTML);
  check("a declared prop doesn't fall through", !b.hasAttribute("kind") && b.classList.contains("btn-primary"));
  check("class merges: the template's own, then the tag's, in order", b.className == "btn btn-primary wide on", b.className);
  check("style merges, the tag's last", b.getAttribute("style") == "color: red; margin: 0px;", b.getAttribute("style"));
  check("for other attributes the tag wins over the template", b.title == "theirs" && b.getAttribute("data-x") == "outer", b.outerHTML);
  label.value = "Dismiss"; on.value = false;
  check("bindings from the tag are evaluated where it was written, and stay live", b.getAttribute("aria-label") == "Dismiss" && b.className == "btn btn-primary wide", b.outerHTML);
  fire(b); check("both listeners run: the template's and the tag's", b.dataset.own == "yes" && clicks.join() == "click", clicks.join());
  check("no warnings", warnings.length == 0, warnings.join(" | "));
  app.unmount(); }
// chain of component roots
{ const tone = ref("a");
  const Inner = { props: { size: { type: String } }, template: `<span class="inner" :data-size="size"></span>` };
  const Outer = { components: { Inner }, template: `<Inner class="outer" size="s" title="outer" />` };
  const C = { components: { Outer }, setup() { return { tone }; }, template: `<Outer :class="tone" title="app" size="l" data-k="1" />` };
  const app = mount(C); const span = $("span");
  check("through a component root: attributes reach the element", span.getAttribute("data-k") == "1" && span.title == "app", span.outerHTML);
  check("classes from every level, closest first", span.className == "inner outer a", span.className);
  check("an outer tag can fill the inner root's prop, and wins", span.getAttribute("data-size") == "l", span.outerHTML);
  tone.value = "b"; check("still live from the outermost scope", span.className == "inner outer b");
  app.unmount(); }
// conditional root
{ const show = ref(true);
  const Maybe = { setup() { return { show }; }, template: `<p m-if="show">yes</p><b m-else>no</b>` };
  const C = { components: { Maybe }, template: `<Maybe id="m" />` };
  const app = mount(C);
  check("an m-if root: the shown branch gets them", $("p").id == "m");
  show.value = false; check("…and so does the next branch", $("b").id == "m");
  app.unmount(); }
// several roots, inheritAttrs
{ const Two = { template: `<i></i><u></u>` };
  const Off = { inheritAttrs: false, template: `<em></em>` };
  const OffTwo = { inheritAttrs: false, template: `<i></i><u></u>` };
  const C = { components: { Two, Off, OffTwo }, template: `<Two id="t" @click="x" /><Off id="o" /><OffTwo id="p" />` };
  const app = mount(C);
  check("several roots: nothing passed on, with a warning", !document.querySelector("#t") && warnings.some(w => w.includes(`<Two> has no single root, so id, @click on its tag can't be passed on`)), warnings.join(" | "));
  check("inheritAttrs: false keeps them off the root, without a warning", !$("em").hasAttribute("id") && !warnings.some(w => w.includes("OffTwo")));
  app.unmount(); }
// the sign-in page is unaffected
{ const fs = await import("node:fs"); const { default: Button } = await import("./fixtures/Button.ts"); const { default: TextField } = await import("./fixtures/TextField.ts"); const { default: AppLogo } = await import("./fixtures/AppLogo.ts");
  const appTemplate = fs.readFileSync(new URL("./fixtures/SignIn.ts", import.meta.url), "utf8").match(/\/\* HTML \*\/\s*`([\s\S]*?)`/)[1];
  const { reactive } = await import("@mana-js/reactivity");
  const App = { components: { AppLogo, Button, TextField }, setup() { return { email: ref(""), password: ref(""), errors: reactive({}), serverError: ref(null), submitting: ref(false), submit() {} }; }, template: appTemplate };
  const app = mount(App);
  check("App: every TextField and Button parameter is a prop, so nothing falls through", $(".field").attributes.length == 1 && $(".btn").getAttribute("class") == "btn primary" && warnings.length == 0, $(".field").outerHTML.slice(0, 60) + " " + warnings.join());
  app.unmount(); }
