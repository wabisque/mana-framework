import { check } from "@mana-js/testing/check";
import { useDom } from "@mana-js/testing/dom";

const w = useDom('<main id="app"></main>');

const warnings = [], errors = []; console.warn = m => warnings.push(m); console.error = (m, e) => errors.push(`${m} ${e?.message ?? ""}`);
const { createApp, onMounted, useTemplateRef } = await import("@mana-js/runtime"); const { computed, reactive, ref, watch } = await import("@mana-js/reactivity");

const take = () => warnings.splice(0).join(" | ");
const host = () => { const el = document.createElement("div"); document.body.append(el); return el; };

// A returned ref
{
  let inSetup = "unset", inMounted = null, field;
  const show = ref(true);
  createApp({ setup() { field = ref(null); inSetup = field.value; onMounted(() => inMounted = field.value); return { field, show }; },
    template: `<input ref="field" m-if="show" class="name">` }).mount(host());
  check("a returned ref is null during setup()", inSetup === null);
  check("…holds the element by onMounted()", inMounted instanceof w.HTMLInputElement && inMounted.className == "name");
  check("ref isn't put on the element as an attribute", !inMounted.hasAttribute("ref"));
  show.value = false;
  check("…and goes back to null once the element goes", field.value === null);
  show.value = true;
  check("…and holds the new element when it's back", field.value instanceof w.HTMLInputElement && field.value !== inMounted);
}

// useTemplateRef, untyped and typed, and both at once
{
  let any, typed, wrong, returned, mounted = [];
  const App = { setup() {
    any = useTemplateRef("box"); typed = useTemplateRef("field", HTMLInputElement); wrong = useTemplateRef("field", HTMLButtonElement);
    returned = ref(null);
    const width = computed(() => typed.value?.value ?? "none");
    onMounted(() => mounted.push(width.value));
    return { field: returned };
  }, template: `<div ref="box"><input ref="field" value="Cash"></div>` };
  createApp(App).mount(host());
  check("useTemplateRef(name): the element, without setup() returning it", any.value instanceof w.HTMLDivElement);
  check("useTemplateRef(name, type): typed, when it's that type", typed.value instanceof w.HTMLInputElement);
  check("…null when it isn't", wrong.value === null);
  check("a returned ref and useTemplateRef() of the same name are both filled", returned.value === typed.value);
  check("…and what depends on it sees it by onMounted()", mounted[0] == "Cash");
  try { any.value = 1; check("useTemplateRef's ref is read-only", false); } catch { check("useTemplateRef's ref is read-only", true); }
}

// In an m-for row: a list
{
  const items = reactive(["a", "b", "c"]); let rows;
  createApp({ setup() { rows = useTemplateRef("row"); return { items }; }, template: `<ul><li m-for="item in items" :key="item" ref="row">{{ item }}</li></ul>` }).mount(host());
  check("inside m-for, a ref holds a list of the rows' elements", Array.isArray(rows.value) && rows.value.map(li => li.textContent).join() == "a,b,c", rows.value?.length);
  items.splice(1, 1);
  check("…a row that goes leaves it", rows.value.map(li => li.textContent).join() == "a,c");
  items.push("d");
  check("…a new row joins it", rows.value.length == 3 && rows.value.some(li => li.textContent == "d"));
  const seen = [];
  createApp({ setup() { const list = ref([]); watch(() => list.value.length, n => seen.push(n)); return { list, items }; }, template: `<p m-for="item in items" ref="list">{{ item }}</p>` }).mount(host());
  items.push("e");
  check("a returned ref([]) works the same, and changes are watched", seen.at(-1) == 4, seen.join());
}

// Mistakes
{
  take();
  createApp({ setup: () => ({ helper() {} }), template: `<div><span ref="nothing"></span><span ref="helper"></span><span :ref="'x'"></span></div>` }).mount(host());
  const said = take();
  check("a ref that fills nothing warns, naming it", said.includes(`ref="nothing" in <Root> fills nothing`) && said.includes(`ref="helper"`));
  check(":ref warns that only ref=\"name\" is supported", said.includes("has :ref; only a plain ref=\"name\" is supported"));
  useTemplateRef("x");
  check("useTemplateRef() outside setup() warns", take().includes("useTemplateRef() only works in a component's setup()"));
}

// On a component's tag: its public instance
{
  const Counter = { name: "Counter", props: { start: Number }, setup(props) { const count = ref(props.start ?? 0); const label = "Count"; function add() { count.value++; } return { count, label, add }; }, template: `<button @click="add()">{{ count }}</button>` };
  const Picker = { name: "Picker", setup(_, { expose }) { const open = ref(false); const secret = ref("hidden"); function show() { open.value = true; } expose({ open, show }); return { open, secret, show }; }, template: `<p class="picker">{{ open ? "open" : "closed" }}</p>` };
  let counter, picker, typedCounter;
  const root = host();
  createApp({ components: { Counter, Picker }, setup() { counter = ref(null); picker = useTemplateRef("picker"); typedCounter = useTemplateRef("counter", HTMLElement); return { counter }; },
    template: `<div><Counter ref="counter" :start="2" title="t" /><Picker ref="picker" /></div>` }).mount(root);
  check("a ref on a component's tag gets its public instance: its bindings, refs unwrapped", counter.value?.count === 2 && counter.value.label == "Count" && typeof counter.value.add == "function");
  check("…not passed to the component as an attribute", !root.querySelector("button").hasAttribute("ref") && root.querySelector("button").getAttribute("title") == "t");
  counter.value.add();
  check("…calling a function works on the instance", counter.value.count === 3 && root.querySelector("button").textContent == "3");
  counter.value.count = 10;
  check("…setting a ref's name sets the ref", root.querySelector("button").textContent == "10");
  take(); counter.value.label = "x";
  check("…setting anything else warns", take().includes(`"label" of <Counter> isn't a ref`) && counter.value.label == "Count");
  check("expose() limits it to what's exposed", picker.value && "open" in picker.value && "show" in picker.value && !("secret" in picker.value));
  picker.value.show();
  check("…which works as usual", picker.value.open === true && root.querySelector(".picker").textContent == "open");
  check("useTemplateRef(name, HTMLElement) on a component is null (it isn't an element)", typedCounter.value === null);
}

// In slot content: the ref belongs to the template it's written in
{
  const Card = { name: "Card", setup() { return {}; }, template: `<section><slot></slot></section>` };
  let inner;
  createApp({ components: { Card }, setup() { inner = useTemplateRef("inner"); return {}; }, template: `<Card><b ref="inner">hi</b></Card>` }).mount(host());
  check("a ref in slot content fills the component that wrote it", inner.value?.textContent == "hi");
}

check("no unexpected warnings or errors", !warnings.length && !errors.length, [...warnings, ...errors].join(" | "));
