import { check } from "@mana-js/testing/check";
import { useDom } from "@mana-js/testing/dom";

const w = useDom('<main id="app"></main>');

const warnings = [], errors = []; console.warn = m => warnings.push(m); console.error = (m, e) => errors.push(`${m} ${e?.message ?? ""}`);
const origLog = console.log; console.log = (...a) => { if(typeof a[0] == "string") origLog(...a); };
const { createApp } = await import("@mana-js/runtime"); const { ref, effect } = await import("@mana-js/reactivity");

const fire = (el, type = "click") => el.dispatchEvent(new w.Event(type, { bubbles: true, cancelable: true }));
const mount = C => { warnings.length = 0; errors.length = 0; const app = createApp(C); app.mount("#app"); return app; };
const $ = s => document.querySelector("#app " + s);
{ let emitFn; const open = ref(true), picked = ref(null), log = [];
  const Dialog = { emits: ["close", "itemPicked"], setup(_props, { emit }) { emitFn = emit; return { pick: item => emit("item-picked", item, "extra") }; },
    template: `<div class="dialog"><button class="x" @click="$emit('close')">×</button><button class="pick" @click="pick('b')">b</button><button class="multi" @click="$emit('close', 1); $emit('close', 2)">2</button></div>` };
  const C = { components: { Dialog }, setup() { return { open, picked, log, choose: (item, more) => log.push(`${item}+${more}`) }; },
    template: `<Dialog m-if="open" @close="open = false" @item-picked="choose" @item-picked.once="picked = $event" @click="log.push('dom click')" />` };
  const app = mount(C);
  fire($(".pick")); check("a method listener gets everything emitted; a statement gets the first as $event", log.join() == "b+extra,dom click" && picked.value == "b", log.join() + " " + picked.value);
  check("an undeclared @click still falls through as a DOM listener on the root (C10), after the emit, as the click bubbles", log[1] == "dom click");
  log.length = 0; picked.value = null; fire($(".pick")); check(".once ran only the first time", log.join() == "b+extra,dom click" && picked.value === null, log.join());
  check("a declared event's listener isn't on the root as a DOM listener", (log.length = 0, fire($(".x")), !log.length || log.join() == "dom click"));
  check("$emit in the template closes it through the parent's statement", open.value === false && !$(".dialog"));
  check("no warnings", warnings.length == 0, warnings.join(" | "));
  emitFn("close"); check("emit after unmount reaches nobody", open.value === false && errors.length == 0);
  app.unmount(); }
{ let runs = 0; const a = ref(0), b = ref(0);
  const Kid = { emits: ["both"], template: `<i @click="$emit('both')"></i>` };
  const C = { components: { Kid }, setup() { return { a, b }; }, template: `<Kid @both="a = a + 1; b = b + 1" />` };
  effect(() => { a.value; b.value; runs++; }); runs = 0;
  const app = mount(C); fire($("i"));
  check("a listener is one batch", runs == 1 && a.value == 1 && b.value == 1, `runs ${runs}`);
  app.unmount(); }
{ const Kid = { emits: ["done"], setup(_p, { emit }) { return { go: () => emit("undeclared", 1) }; }, template: `<i @click="go"></i>` };
  const C = { components: { Kid }, setup() { return { got: [] }; }, template: `<Kid @done.prevent="got.push(1)" @undeclared="got.push($event)" />` };
  const app = mount(C);
  check(".prevent on a component event warns", warnings.some(w => w.includes(`@done.prevent="got.push(1)": only .once applies to a component's events, not .prevent`)), warnings.join(" | "));
  fire($("i")); check("emitting an undeclared event warns", warnings.some(w => w.includes(`<Kid> emitted "undeclared", which isn't in its emits`)), warnings.join(" | "));
  app.unmount(); }
{ const Btn = { emits: ["press"], template: `<button @click="$emit('press', 'x')"></button>` };
  const Toolbar = { components: { Btn }, template: `<Btn class="tb" />` };
  const got = [];
  const C = { components: { Toolbar }, setup() { return { got }; }, template: `<Toolbar @press="got.push($event)" />` };
  const app = mount(C); fire($("button"));
  check("a listener on an outer tag reaches an inner root component that emits it", got.join() == "x", got.join());
  app.unmount(); }
{ const Kid = { emits: ["boom"], template: `<i @click="$emit('boom')"></i>` };
  const C = { components: { Kid }, setup() { return { fail() { throw new Error("bad"); } }; }, template: `<Kid @boom="fail()" />` };
  const app = mount(C); fire($("i"));
  check("a listener that throws is reported", errors.some(e => e.includes(`Couldn't run @boom="fail()"`) && e.includes("bad")), errors.join(" | "));
  app.unmount(); }
