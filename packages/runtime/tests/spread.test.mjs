import { check } from "@mana-js/testing/check";
import { useDom } from "@mana-js/testing/dom";

const w = useDom('<main id="app"></main>');

const warnings = [], errors = []; console.warn = m => warnings.push(m); console.error = (m, e) => errors.push(`${m} ${e?.message ?? ""}`);
const { createApp } = await import("@mana-js/runtime"); const { ref, reactive } = await import("@mana-js/reactivity");

const fire = (el, type = "click") => el.dispatchEvent(new w.Event(type, { bubbles: true, cancelable: true }));
const mount = C => { warnings.length = 0; errors.length = 0; const app = createApp(C); app.mount("#app"); return app; };
const $ = s => document.querySelector("#app " + s);
// spread on elements
{ const extra = reactive({ title: "t", class: "x", "data-k": 1, key: "no" }), clicks = [];
  const C = { setup() { return { extra, clicks, first: { id: "spread", title: "early" } }; },
    template: `<div class="a" m-bind="extra" id="own"></div><p m-bind="first" id="later"></p><b id="early" m-bind="first"></b><i m-bind="{ onClick: () => clicks.push('i'), 'aria-label': 'L' }"></i>` };
  const app = mount(C); const div = $("div");
  check("a spread's keys become attributes", div.title == "t" && div.getAttribute("data-k") == "1" && div.id == "own", div.outerHTML);
  check("class merges in order", div.className == "a x");
  check("key is reserved", !div.hasAttribute("key"));
  check("order decides: a later attribute wins over a spread, a later spread over an attribute", $("p").id == "later" && $("b").id == "spread", $("p").outerHTML + $("b").outerHTML);
  extra.title = "t2"; delete extra["data-k"]; extra.role = "note";
  check("keys added, changed and removed follow the object", div.title == "t2" && !div.hasAttribute("data-k") && div.getAttribute("role") == "note", div.outerHTML);
  fire($("i")); check("an onClick function in a spread is a listener", clicks.join() == "i" && $("i").getAttribute("aria-label") == "L");
  app.unmount(); }
// m-on with an object
{ const log = [], handlers = reactive({ click: () => log.push("a") });
  const C = { setup() { return { handlers, log }; }, template: `<button m-on="handlers"></button><em m-on.stop="handlers"></em>` };
  const app = mount(C); const b = $("button");
  fire(b); check("m-on with an object listens to each key", log.join() == "a");
  handlers.click = () => log.push("b"); fire(b); check("swapping a handler replaces the listener", log.join() == "a,b", log.join());
  handlers.focus = () => log.push("f"); fire(b, "focus"); check("a new key adds a listener", log.at(-1) == "f");
  delete handlers.click; fire(b); check("a removed key removes the listener", log.join() == "a,b,f", log.join());
  check("modifiers on it warn", warnings.some(w => w.includes("modifiers don't apply to m-on with an object")));
  app.unmount(); }
// spreads on components, and $attrs
{ const options = reactive({ label: "Hi", id: "c1", "aria-label": "card" });
  const Card = { props: { label: { type: String } }, template: `<section>{{ label }}</section>` };
  const C = { components: { Card }, setup() { return { options }; }, template: `<Card m-bind="options" />` };
  const app = mount(C); const section = $("section");
  check("a spread fills a component's props", section.textContent == "Hi");
  check("…and its other keys fall through, without the props", section.id == "c1" && section.getAttribute("aria-label") == "card" && !section.hasAttribute("label"), section.outerHTML);
  options.label = "Bye"; check("the spread prop stays live", section.textContent == "Bye");
  app.unmount(); }
{ let seen; const focused = [], tip = ref("tip");
  const Field = { inheritAttrs: false, props: { label: { type: String } }, setup(_p, { attrs }) { seen = attrs; return {}; },
    template: `<label>{{ label }}<input m-bind="$attrs"></label>` };
  const C = { components: { Field }, setup() { return { focused, tip }; }, template: `<Field label="Name" placeholder="Your name" :title="tip" class="wide" @focus="focused.push('focus')" />` };
  const app = mount(C); const input = $("input"), label = $("label");
  check("inheritAttrs: false keeps the root clean", !label.hasAttribute("placeholder") && !label.hasAttribute("class"), label.outerHTML.slice(0, 40));
  check("m-bind=\"$attrs\" puts them on the input", input.placeholder == "Your name" && input.title == "tip" && input.className == "wide", input.outerHTML);
  fire(input, "focus"); check("…listeners included", focused.join() == "focus");
  tip.value = "new"; check("$attrs stays live", input.title == "new" && seen.title == "new");
  check("setup's attrs is the same object, without props", !("label" in seen) && typeof seen.onFocus == "function", Object.keys(seen).join());
  app.unmount(); }
{ const C = { setup() { return { n: 1 }; }, template: `<div m-bind="n"></div>` };
  const app = mount(C); check("spreading something that isn't an object warns", warnings.some(w => w.includes("needs an object to spread, not number")));
  app.unmount(); }
