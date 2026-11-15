import { check } from "@mana-js/testing/check";
import { useDom } from "@mana-js/testing/dom";

const w = useDom('<main id="app"></main>');

const warnings = [], errors = []; console.warn = m => warnings.push(m); console.error = (m, e) => errors.push(`${m} ${e?.message ?? ""}`);
const { createApp } = await import("@mana-js/runtime"); const { ref, reactive } = await import("@mana-js/reactivity");


// A bound :value on a <select> whose options are its children (static, or from m-for).
const chosen = ref("b");
const rows = reactive([{ id: 1, role: "viewer" }, { id: 2, role: "admin" }]);
const root = document.getElementById("app");
createApp({ setup: () => ({ chosen, rows, options: ["admin", "accountant", "viewer"] }), template: `<div>
  <select class="static" :value="chosen"><option value="a">A</option><option value="b">B</option><option value="c">C</option></select>
  <select class="looped" m-for="row in rows" :key="row.id" :value="row.role"><option m-for="option in options" :value="option">{{ option }}</option></select>
</div>` }).mount(root);
const looped = () => [...root.querySelectorAll("select.looped")].map(s => s.value).join();
check("a bound value picks its option, with static options", root.querySelector("select.static").value == "b");
check("…and with options from m-for", looped() == "viewer,admin", looped());
chosen.value = "c";
check("it stays live", root.querySelector("select.static").value == "c");
rows[0] = { id: 1, role: "accountant" };
check("a row rebuilt with a new value shows it (its options are there first)", looped() == "accountant,admin", looped());
check("no errors or warnings", !errors.length && !warnings.length, errors.concat(warnings).join(" | "));
