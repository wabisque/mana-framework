// An app that gives Mana every reason to warn, run by production.test.mjs under one condition or the other:
// it prints, as JSON, what reached the console and whether the console tools are there.
import { useDom } from "@mana-js/testing/dom";

const w = useDom('<main id="app"></main>', { url: "http://ledger.test/" });
const warnings = []; console.warn = (...m) => warnings.push(m.join(" "));
const errors = []; console.error = (...m) => errors.push(String(m[0]));
const { createApp, onMounted } = await import("@mana-js/runtime"); const { ref } = await import("@mana-js/reactivity");

onMounted(() => {});
const App = {
  setup() { return { rows: ref([{ id: 1 }, { id: 1 }]), boom() { throw new Error("boom"); } }; },
  template: `<div><Unknown /><p>{{ missing }}</p><i m-for="row in rows" :key="row.id">{{ row.id }}</i><button @click="boom()">go</button></div>`,
};
createApp(App).mount("#app");
document.querySelector("button").dispatchEvent(new w.Event("click"));
process.stdout.write(JSON.stringify({ warnings, errors, tools: Object.hasOwn(globalThis, "__MANA__"), rows: document.querySelectorAll("i").length }));
