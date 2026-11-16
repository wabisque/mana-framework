// `<script setup>` (F10, F11): a component's script as its setup()'s body, run end to end — compiled as
// the Vite plugin compiles it, loaded, mounted and used — and what the compiler turns down.
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { fileURLToPath } from "node:url";
import { check } from "@mana-js/testing/check";
import { useDom } from "@mana-js/testing/dom";

const { compile, componentModule, filePart, partSource } = await import("@mana-js/mana/compiler");

// `.mana` files load as Vite serves them: the file as its component module, and each part by its query.
registerHooks({
  load(url, context, nextLoad) {
    const address = new URL(url);

    if(address.protocol != "file:" || !address.pathname.endsWith(".mana"))
      return nextLoad(url, context);

    const compiled = compile(readFileSync(fileURLToPath(address), "utf8"), { file: address.pathname.split("/").at(-1) });
    const part = filePart(address.search.slice(1));
    const source = part ? partSource(compiled, part) : componentModule(compiled);

    return { format: part?.type == "style" ? "module" : "module-typescript", source: part?.type == "style" ? "export {};" : source, shortCircuit: true };
  },
});

const w = useDom('<main id="app"></main>');
const warnings = [], errors = []; console.warn = m => warnings.push(m); console.error = (m, e) => errors.push(`${m} ${e?.message ?? ""}`);
const { createApp, defineComponent, ref, useAttrs, useSlots } = await import("@mana-js/mana");
const { default: Card, SIZES } = await import("./fixtures/setup/Card.mana");
const { default: Plain } = await import("./fixtures/setup/Plain.mana");
const { default: Overridden } = await import("./fixtures/setup/Overridden.mana");

// ---------- What it compiles to ----------
check("the component: its options, props and events from the macros", Card.name == "SetupCard" && Card.inheritAttrs === false && Object.keys(Card.props).join() == "title,count" && Card.emits.join() == "close" && typeof Card.setup == "function");
check("the plain <script>'s exports are the module's", SIZES?.join() == "small,large");

// ---------- Running ----------
const closed = [];
let card;
const App = defineComponent({
  components: { Card, Plain, Overridden },
  setup() {
    const title = ref("Accounts");

    return { title, onClose: count => closed.push(count) };
  },
  template: `<div><Card id="main" :title="title" :count="3" @close="onClose">inside</Card><Plain /><Overridden /></div>`,
});
const app = createApp(App);
app.component("Shared", { template: `<s>shared</s>` });
app.mount("#app");
const $ = selector => w.document.querySelector(selector);

check("props reach the template by name, and the script as `props`", $("h2")?.textContent == "Accounts" && $(".badge")?.textContent == "×6", $(".badge")?.textContent);
check("a component imported at the top is used by its tag, with no `components`", $(".badge") != null);
check("the plain script's values reach the template too", $(".badge")?.textContent.startsWith("×"));
check("every top-level value: refs, destructured names, a regular expression with braces in it, a Map", $(".facts")?.textContent == "calm small 1 slotted }{ 1", $(".facts")?.textContent);
check("useAttrs(): what the tag passes on, with inheritAttrs: false from defineOptions()", $("section")?.id == "main" && !$("div > section[id]")?.hasAttribute("title"));
$("button").dispatchEvent(new w.Event("click"));
await Promise.resolve();
check("defineEmits(): emit() calls the tag's listener", closed.join() == "1" && $("button")?.textContent == "1", closed.join());
check("plain JavaScript: props destructured, a ref from them", $(".plain")?.textContent == "5");
$(".plain").dispatchEvent(new w.Event("click"));
await Promise.resolve();
check("…and updating", $(".plain")?.textContent == "6");
check("local components (defineOptions) are found before imported ones, app-wide ones after", $(".overridden u")?.textContent == "local" && $(".overridden s")?.textContent == "shared", $(".overridden")?.innerHTML);

// defineExpose(): what a ref on the tag sees.
const { useTemplateRef } = await import("@mana-js/mana");
let instance;
createApp({ components: { Card }, setup() { instance = useTemplateRef("card"); return {}; }, template: `<Card title="y" ref="card" />` }).mount(w.document.body.appendChild(w.document.createElement("div")));
check("defineExpose(): a ref on the tag sees what it exposes, and only that", instance?.value && Object.keys(instance.value).sort().join() == "clicks,close" && typeof instance.value.close == "function", instance?.value && Object.keys(instance.value).join());

// ---------- useAttrs() and useSlots() in a plain setup() ----------
let found;
createApp({ components: { Inner: { setup() { found = { attrs: useAttrs(), slots: useSlots() }; return {}; }, template: "<i></i>" } }, template: `<Inner data-x="1">y</Inner>` }).mount(w.document.body.appendChild(w.document.createElement("div")));
check("useAttrs() and useSlots() in a plain setup() too", found?.attrs["data-x"] == "1" && found?.slots.default === true, JSON.stringify(found));
let outside = null;
try { useAttrs(); } catch(error) { outside = error.message; }
check("…and outside setup(), a clear error", outside == "[mana] useAttrs() only works in setup() or <script setup>.", outside);

// ---------- What the compiler turns down ----------
const mistake = source => { try { compile(source, { file: "Bad.mana" }); return "no error"; } catch(error) { return error.message; } };
const setup = (body, lang = ' lang="ts"') => `<template><p></p></template>\n<script setup${lang}>\n${body}\n</script>`;
check("exporting from <script setup>", mistake(setup("export const a = 1;")) == "Bad.mana:3:1: <script setup> can't export: put what the file exports in a plain <script> beside it.", mistake(setup("export const a = 1;")));
check("a macro inside a function", mistake(setup("function f() { defineProps({}); }")) == "Bad.mana:3:16: defineProps() only works at the top of <script setup>, not inside a function, block or expression.", mistake(setup("function f() { defineProps({}); }")));
check("a macro twice", mistake(setup("defineEmits([]);\ndefineEmits([]);")).startsWith("Bad.mana:4:1: defineEmits() is called twice"));
check("type-only props", mistake(setup("const p = defineProps<{ a: string }>();")).startsWith("Bad.mana:3:22: defineProps<…>() isn't supported"), mistake(setup("const p = defineProps<{ a: string }>();")));
check("a macro in a plain <script>", mistake('<template><p></p></template><script lang="ts">defineProps({});</script><script setup lang="ts"></script>').includes("defineProps() only works in <script setup>"));
check("export default beside <script setup>", mistake('<template><p></p></template><script lang="ts">export default {};</script><script setup lang="ts"></script>').includes("can't export default"));
check("two <script setup>s", mistake(`${setup("")}<script setup lang="ts"></script>`).includes("at most one <script setup>"));
check("the two scripts in different languages", mistake('<template><p></p></template><script>const a = 1;</script><script setup lang="ts"></script>').includes("in one language"));
check("an unclosed template literal, at where it starts", mistake(setup("const a = `x${1}")).startsWith("Bad.mana:3:11: The template literal is never closed"), mistake(setup("const a = `x${1}")));
check("setup with a value", mistake('<template><p></p></template><script setup="yes"></script>').includes("setup takes no value"));

check("no warnings or errors", !warnings.length && !errors.length, [...warnings, ...errors].join(" | "));
