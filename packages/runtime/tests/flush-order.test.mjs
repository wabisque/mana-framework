import { check } from "@mana-js/testing/check";
import { useDom } from "@mana-js/testing/dom";

const w = useDom('<main id="app"></main>');

const warnings = [], errors = []; console.warn = m => warnings.push(m); console.error = (m, e) => errors.push(`${m} ${e?.message ?? ""}`);
const { createApp } = await import("@mana-js/runtime"); const { computed, effect, ref, reactive, watch } = await import("@mana-js/reactivity");


// Rows reading a computed list by index, the computed read before the list too (so it hears of a change
// first): replacing the items with fewer, new ones must not run the rows being removed on the new list.
const form = reactive({ items: [{ key: 1, n: 1 }, { key: 2, n: 2 }, { key: 3, n: 3 }] });
const root = document.getElementById("app");
createApp({ setup() {
  const read = computed(() => form.items.map(item => ({ label: `#${item.n}` })));

  return { form, read };
}, template: `<div>
  <b>{{ read.length }} rows</b>
  <p m-for="(item, index) in form.items" :key="item.key">{{ read[index].label }}</p>
</div>` }).mount(root);
const shown = () => [...root.querySelectorAll("p")].map(p => p.textContent).join();
check("the rows, from the computed list", shown() == "#1,#2,#3" && root.querySelector("b").textContent == "3 rows");
form.items = [{ key: 4, n: 4 }, { key: 5, n: 5 }];
check("fewer, new items: the new rows, and no row ran on the new list", shown() == "#4,#5" && !errors.length, errors.join(" | "));
form.items = [{ key: 6, n: 6 }, { key: 7, n: 7 }, { key: 8, n: 8 }];
form.items = [{ key: 6, n: 6 }];
check("…and again, keeping one", shown() == "#6" && root.querySelector("b").textContent == "1 rows" && !errors.length, errors.join(" | "));

// A flush runs effects in the order they were made, whatever order they were queued in.
const source = ref(0);
const order = [];
const late = ref(0);
effect(() => { late.value; order.push("first"); });
effect(() => { source.value; order.push("second"); late.value = source.value; });
order.length = 0;
source.value = 1;
check("an effect queued during a flush still runs in the order made", order.join() == "second,first", order.join());
check("no errors or warnings", !errors.length && !warnings.length, errors.concat(warnings).join(" | "));
