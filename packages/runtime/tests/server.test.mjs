// Rendering on a server (M14): renderToString() with no browser, and the same components through createApp().mount() in one. Each case's server HTML, read by a browser's parser, is compared with the page Mana builds
// there (without the anchors Mana keeps for m-if and m-for) — so the two can't differ in what they mean.
import { check } from "@mana-js/testing/check";
import { useDom } from "@mana-js/testing/dom";

const { renderToString, createApp, defineComponent, onMounted, onUnmounted } = await import("@mana-js/runtime");
const { ref, computed } = await import("@mana-js/reactivity");

console.warn = () => {};

const mounted = [];
const Item = defineComponent({ props: { label: { type: String }, n: { type: Number } }, template: `<li :class="['x', { on: n == 1 }]" :style="{ fontSize: '12px' }">{{ label }}</li>` });
const Card = defineComponent({ inheritAttrs: true, template: `<div class="card"><Slot name="head" title="T">no head</Slot><Slot /><Slot name="foot">default foot</Slot></div>` });
const Tag = defineComponent({ template: `<em><Slot /></em>` });
const Hooked = defineComponent({ setup() { onMounted(() => mounted.push("mounted")); onUnmounted(() => mounted.push("unmounted")); return {}; }, template: `<b>hooked</b>` });
const Marked = { mark: "data-m-abc", template: `<p>marked <span>inner</span></p>` };

const cases = {
  "text and interpolation, escaped": [{ props: { name: { type: String } }, template: `<h1 title="a & b">Hi {{ name }} &amp; {{ 1 + 2 }}</h1>` }, { name: `<Wes> & "co"` }],
  "void tags, boolean attributes, null and false left out": [{ template: `<input type="text" disabled :readonly="false" :hidden="true" :title="null"><br><img src="a.png" alt=""><hr>` }, {}],
  "class and style, written and bound together": [{ template: `<div class="a b" :class="['c', { d: true, e: false }]" style="color: red" :style="{ fontSize: '12px', margin: '4px' }" :data-x="1">x</div>` }, {}],
  "m-if, m-else-if, m-else": [{ setup: () => ({ n: 2 }), template: `<p m-if="n == 1">one</p><p m-else-if="n == 2">two</p><p m-else>many</p>` }, {}],
  "m-for over an array, an object, a number, with index and destructuring": [{ setup: () => ({ list: ["a", "<b>"], obj: { x: 1, y: 2 }, rows: [{ id: 1, tag: "p" }, { id: 2, tag: "q" }] }), template: `<ul><li m-for="(v, i) in list" :key="i">{{ i }}:{{ v }}</li></ul><i m-for="(v, k) in obj">{{ k }}={{ v }}</i><s m-for="n in 3">{{ n }}</s><u m-for="{ id, tag } in rows" :key="id">{{ id }}{{ tag }}</u>` }, {}],
  "components, props and the way a prop is typed": [{ components: { Item }, setup: () => ({ labels: ["a", "b"] }), template: `<ul><Item m-for="(l, i) in labels" :label="l" :n="i" /></ul>` }, {}],
  "a component's attributes passed to its single root (C10)": [{ components: { Tag }, template: `<Tag id="t" class="k" :title="'hi'">inside</Tag>` }, {}],
  "slots: default, named, scoped props and fallbacks": [{ components: { Card }, template: `<Card><template #head="slot">[{{ slot.title }}]</template><span>body</span></Card>` }, {}],
  "the component's own bindings: ref, computed": [{ setup() { const a = ref(2); return { a, b: computed(() => a.value * 3) }; }, template: `<p>{{ a }} {{ b }}</p>` }, {}],
  "<Component :is>": [{ components: { Tag }, setup: () => ({ which: "Tag", el: "section" }), template: `<Component :is="which">x</Component><Component :is="el" id="s">y</Component>` }, {}],
  "m-on and custom directives are left off": [{ setup: () => ({ go() {} }), template: `<button @click="go()" m-shiny="1" class="b">go</button>` }, {}],
  "scoped styles' marks, on a component's root too": [{ components: { Marked }, mark: "data-m-root", template: `<Marked /><div>r</div>` }, {}],
  "an SVG and what's inside it": [{ template: `<svg viewBox="0 0 2 2"><circle cx="1" cy="1" r="1" :fill="'red'" /></svg>` }, {}],
  "m-bind with an object": [{ setup: () => ({ attrs: { id: "o", "aria-label": "L", title: null } }), template: `<a m-bind="attrs" href="/x">go</a>` }, {}],
  "a component given an object of props": [{ components: { Item }, setup: () => ({ p: { label: "z", n: 1 } }), template: `<Item m-bind="p" />` }, {}],
};

// What the server renders — before there's any DOM at all.
check("a server render needs no DOM: there's none in this process", typeof document == "undefined" && typeof window == "undefined");

const rendered = Object.fromEntries(Object.entries(cases).map(([name, [component, props]]) => [name, renderToString(component, { props })]));

check("it leaves no DOM behind either", typeof document == "undefined" && typeof Element == "undefined");

useDom('<div id="app"></div>');

// A page without its anchors, each element's attributes in alphabetical order: what an attribute's position says is nothing.
const plain = html => {
  const box = document.createElement("div");

  box.innerHTML = html.replace(/<!--[^>]*-->/g, "");

  for(const element of box.querySelectorAll("*")) {
    for(const { name, value } of [...element.attributes].sort((a, b) => a.name.localeCompare(b.name))) {
      element.removeAttribute(name);
      element.setAttribute(name, value);
    }
  }

  return box.innerHTML;
};

for(const [name, [component, props]] of Object.entries(cases)) {
  const browser = document.createElement("div");

  document.body.append(browser);
  createApp({ components: { Root: component }, setup: () => ({ props }), template: `<Root m-bind="props" />` }).mount(browser);

  const parsed = document.createElement("div");

  parsed.innerHTML = rendered[name];
  check(`parity: ${name}`, plain(parsed.innerHTML) == plain(browser.innerHTML.replace(/ data-m-app=""/g, "")), `\n  server:  ${plain(parsed.innerHTML)}\n  browser: ${plain(browser.innerHTML)}`);
}

// What a browser keeps in properties, the server writes as attributes: a page that's sent is the page as it was filled.
const modelled = renderToString({ setup: () => ({ text: "hi", on: true, off: false, pick: "b", choice: "two", memo: "a<b" }), template: `<input m-model="text"><input type="checkbox" m-model="on"><input type="checkbox" m-model="off"><input type="radio" value="two" m-model="choice"><input type="radio" value="one" m-model="choice"><select m-model="pick"><option value="a">A</option><option value="b">B</option></select><textarea m-model="memo"></textarea>` });

check("m-model: the value, checked and selected are written as attributes, and a textarea's text is its value", modelled == `<input value="hi"><input type="checkbox" checked><input type="checkbox"><input type="radio" value="two" checked><input type="radio" value="one"><select><option value="a">A</option><option value="b" selected>B</option></select><textarea>a&lt;b</textarea>`, modelled);

const hooked = renderToString({ components: { Hooked }, template: `<Hooked />` });

check("no lifecycle hook runs on a server: not onMounted(), not onUnmounted()", mounted.length == 0 && hooked == "<b>hooked</b>", mounted.join());
check("the server keeps m-if and m-for's anchors, as the page does", renderToString({ setup: () => ({ n: 1 }), template: `<p m-if="n">x</p>` }) == "<p>x</p><!--m-if-->");
check("a render's props are given to its component", renderToString({ props: { who: { type: String } }, template: `{{ who }}` }, { props: { who: "Ama" } }) == "Ama");
check("components every template may use, by name", renderToString({ template: `<Tag>x</Tag>` }, { components: { Tag } }) == "<em>x</em>");
check("a scoped component: its elements have its mark", renderToString(Marked) == `<p data-m-abc="">marked <span data-m-abc="">inner</span></p>`, renderToString(Marked));

check("a textarea whose text begins with a line break has it written twice, as the browser drops the first", renderToString({ setup: () => ({ memo: "\nx" }), template: `<textarea m-model="memo"></textarea>` }) == "<textarea>\n\nx</textarea>");
