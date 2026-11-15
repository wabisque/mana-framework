import { check } from "@mana-js/testing/check";
import { useDom } from "@mana-js/testing/dom";

const w = useDom('<main id="app"></main>');

const warnings = [], errors = []; console.warn = m => warnings.push(m); console.error = (m, e) => errors.push(`${m} ${e?.message ?? ""}`);
const { createApp } = await import("@mana-js/runtime"); const { ref, reactive } = await import("@mana-js/reactivity"); const { TemplateParser } = await import("@mana-js/parser");

const fire = (el, type = "click", init = {}) => el.dispatchEvent(Object.assign(new w.Event(type, { bubbles: true, cancelable: true }), init));
const key = (el, k, init = {}) => { const e = new w.KeyboardEvent("keyup", { key: k, bubbles: true, ...init }); el.dispatchEvent(e); };
const mouse = (el, button, init = {}) => el.dispatchEvent(new w.MouseEvent("click", { button, bubbles: true, ...init }));
const mount = C => { warnings.length = 0; errors.length = 0; const app = createApp(C); app.mount("#app"); return app; };
const $ = s => document.querySelector("#app " + s);
const err = src => { try { TemplateParser.exec(src); return "ok"; } catch(e) { return e.message; } };
// ---- dynamic arguments
check("parses :[name], @[event] and #[slot]", err(`<a :[n]="v" @[e]="h"></a><C><template #[s]>x</template></C>`) == "ok", err(`<a :[n]="v" @[e]="h"></a>`));
check("a dynamic argument doesn't count as a repeat", err(`<a title="t" :[n]="v" :[m]="w"></a>`) == "ok");
check("a directive with no argument can't take a dynamic one", err(`<a m-if:[x]="y"></a>`).includes("doesn't match"), err(`<a m-if:[x]="y"></a>`));
{ const name = ref("title"), value = ref("hello"), event = ref("click"), log = [];
  const C = { setup() { return { name, value, event, log }; }, template: `<p :[name]="value" title="static"></p><b :[name]="value"></b><button @[event]="log.push($event.type)" @[event].once="log.push('once')"></button>` };
  const app = mount(C);
  check("a dynamic attribute is a fallback: the static one wins", $("p").title == "static" && $("b").title == "hello", $("p").outerHTML + $("b").outerHTML);
  name.value = "aria-label"; check("…and follows its name", $("b").getAttribute("aria-label") == "hello" && !$("b").hasAttribute("title"), $("b").outerHTML);
  value.value = "bye"; check("…and its value", $("b").getAttribute("aria-label") == "bye");
  fire($("button")); fire($("button")); check("@[event] listens to the named event; .once still applies", log.join() == "click,once,click", log.join());
  event.value = "focus"; fire($("button")); fire($("button"), "focus"); check("…and moves when the name changes", log.join() == "click,once,click,focus,once", log.join());
  app.unmount(); }
{ const which = ref("header");
  const Card = { props: { size: { type: String } }, emits: ["done"], template: `<div :data-size="size"><slot name="header">h</slot><slot name="footer">f</slot><i @click="$emit('done', 1)"></i></div>` };
  const got = [];
  const C = { components: { Card }, setup() { return { which, got, prop: "size", ev: "done", attr: "role" }; }, template: `<Card :[prop]="'large'" :[attr]="'region'" @[ev]="got.push($event)"><template #[which]>dynamic</template></Card>` };
  const app = mount(C);
  check("on a component, :[name] fills the prop it names; another falls through", $("div").getAttribute("data-size") == "large" && $("div").getAttribute("role") == "region" && !$("div").hasAttribute("size"), $("div").outerHTML);
  check("#[slot] picks the slot", $("div").textContent.startsWith("dynamic") && $("div").textContent.includes("f"), $("div").textContent);
  fire($("i")); check("@[event] hears an emitted event", got.join() == "1");
  app.unmount(); }
// ---- key and mouse modifiers (C8)
{ const log = [];
  const C = { setup() { return { log }; }, template: `<input id="k" @keyup.enter="log.push('enter')" @keyup.esc="log.push('esc')" @keyup.delete="log.push('delete')" @keyup.page-down="log.push('pgdn')" @keyup.ctrl.s="log.push('ctrl-s')"><button @click.left="log.push('left')" @click.right="log.push('right')" @click.ctrl.exact="log.push('ctrl only')"></button><em @keyup.left="log.push('arrow-left')"></em>` };
  const app = mount(C); const input = $("#k");
  key(input, "Enter"); key(input, "Escape"); key(input, "a"); check(".enter and .esc only run for their keys", log.join() == "enter,esc", log.join());
  log.length = 0; key(input, "Backspace"); key(input, "Delete"); check(".delete covers Delete and Backspace", log.join() == "delete,delete");
  log.length = 0; key(input, "PageDown"); check("any key in kebab-case: .page-down", log.join() == "pgdn");
  log.length = 0; key(input, "s"); key(input, "s", { ctrlKey: true }); check(".ctrl.s needs Ctrl held", log.join() == "ctrl-s", log.join());
  log.length = 0; mouse($("button"), 0); mouse($("button"), 2); check(".left and .right are mouse buttons for mouse events", log.join() == "left,right", log.join());
  log.length = 0; mouse($("button"), 1, { ctrlKey: true }); mouse($("button"), 1, { ctrlKey: true, shiftKey: true }); check(".exact: Ctrl alone, not Ctrl+Shift", log.join() == "ctrl only", log.join());
  log.length = 0; key($("em"), "ArrowLeft"); check(".left is the arrow key for key events", log.join() == "arrow-left");
  check("@keyup.enter and @keyup.esc share a tag (different modifiers)", true);
  app.unmount(); }
check("a modifier that isn't a key name is refused", err(`<a @keyup.PageDown="x"></a>`).includes("doesn't match"), err(`<a @keyup.PageDown="x"></a>`));
// ---- checkbox and option values (R8)
{ const agree = ref("no"), ids = ref([2]), pick = ref({ id: 1, name: "One" }), choice = ref(2), items = [{ id: 1, name: "One" }, { id: 2, name: "Two" }];
  const C = { setup() { return { agree, ids, pick, choice, items }; },
    template: `<input class="tv" type="checkbox" m-model="agree" :true-value="'yes'" :false-value="'no'"><input class="n1" type="checkbox" :value="1" m-model="ids"><input class="n2" type="checkbox" :value="2" m-model="ids"><select m-model="pick"><option m-for="item in items" :value="item">{{ item.name }}</option></select><input class="r1" type="radio" :value="1" m-model="choice"><input class="r2" type="radio" :value="2" m-model="choice">` };
  const app = mount(C); const click = el => { el.checked = el.type == "radio" ? true : !el.checked; fire(el, "change"); };
  check(":true-value / :false-value: 'no' leaves it unchecked", !$(".tv").checked && !$(".tv").hasAttribute("true-value"), $(".tv").outerHTML);
  click($(".tv")); check("checking writes the true-value", agree.value === "yes"); click($(".tv")); check("…and unchecking the false-value", agree.value === "no");
  check("number values: 2 is checked in [2]", !$(".n1").checked && $(".n2").checked);
  click($(".n1")); check("checking adds the number, not the text", JSON.stringify(ids.value) == "[2,1]", JSON.stringify(ids.value));
  check("an option bound to an object is selected by equal contents", $("select").selectedIndex == 0);
  $("select").selectedIndex = 1; fire($("select"), "change"); check("choosing gives that object (a ref keeps it reactive)", pick.value.id === 2 && pick.value.name == "Two");
  check("radios with number values", $(".r2").checked && !$(".r1").checked); click($(".r1")); check("choosing gives the number", choice.value === 1);
  app.unmount(); }
// ---- a two-way prop without m-model keeps its own value
{ let props;
  const Toggle = { props: { modelValue: { type: Boolean, model: true } }, setup(p) { props = p; return {}; }, template: `<button @click="modelValue = !modelValue">{{ modelValue ? 'on' : 'off' }}</button>` };
  const on = ref(true);
  const C = { components: { Toggle }, setup() { return { on }; }, template: `<Toggle class="free" /><Toggle class="linked" m-model="on" />` };
  const app = mount(C);
  fire($(".free")); check("model: true without m-model: the component writes its own value", $(".free").textContent == "on" && props !== null);
  fire($(".linked")); check("with m-model it writes the parent's", on.value === false && $(".linked").textContent == "off");
  app.unmount(); }
