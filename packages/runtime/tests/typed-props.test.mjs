import { check } from "@mana-js/testing/check";
import { useDom } from "@mana-js/testing/dom";

const w = useDom('<main id="app"></main>');

const warnings = [], errors = []; console.warn = m => warnings.push(m); console.error = (m, e) => errors.push(`${m} ${e?.message ?? ""}`);
const { createApp } = await import("@mana-js/runtime"); const { ref } = await import("@mana-js/reactivity");

const take = () => warnings.splice(0).join(" | ");

// Type guards (C12): what the props check, and (in TypeScript) what types them.
const isPoint = value => typeof value == "object" && value != null && typeof value.x == "number" && typeof value.y == "number";
const isRange = value => typeof value == "object" && value != null && typeof value.from == "string" && typeof value.to == "string";

let seen;
const Chart = { name: "Chart", props: { points: { type: Array, items: isPoint, required: true }, range: { type: Object, validator: isRange }, loose: { type: Array } },
  setup(props) { seen = props; return {}; }, template: `<p>{{ points.length }} points</p>` };

const points = ref([{ x: 1, y: 2 }, { x: 2, y: 4 }]);
const range = ref({ from: "2026-01-01", to: "2026-06-30" });
const root = document.getElementById("app");
createApp({ components: { Chart }, setup: () => ({ points, range }), template: `<Chart :points="points" :range="range" :loose="[1, 'a']" />` }).mount(root);
check("values that pass their checks: no warnings, and the props are what was passed", !warnings.length && seen.points.length == 2 && seen.range.from == "2026-01-01" && root.textContent.trim() == "2 points");
check("a plain Array prop checks nothing inside", !take().includes("loose"));

points.value = [{ x: 1, y: 2 }, { x: "3", y: 4 }];
check("an item the items check turns down warns, naming its index", take() == `[mana] Item 1 of the prop "points" isn't what its items check expects: got Object.`);
check("…and the value is passed anyway", seen.points.length == 2 && root.textContent.trim() == "2 points");
points.value = "lots";
check("items needs an array", take().includes(`The prop "points" expects Array, but got the string "lots".`));
points.value = [{ x: 0, y: 0 }];
range.value = { from: "2026-01-01" };
check("a value its validator turns down warns", take() == `[mana] The prop "range" isn't what its validator expects: got Object.` && seen.range.to === undefined);
range.value = undefined;
check("an optional prop left out isn't checked", !take());

// Without a type: the guard alone
const Only = { name: "Only", props: { at: { validator: isPoint }, list: { items: isPoint } }, setup() { return {}; }, template: `<i></i>` };
createApp({ components: { Only }, setup: () => ({}), template: `<div><Only :at="{ x: 1, y: 1 }" :list="[{ x: 1, y: 1 }]" /><Only :at="5" :list="{}" /></div>` }).mount(document.body.appendChild(document.createElement("div")));
const said = take();
check("a guard needs no type beside it; without one, items still needs an array", said.includes(`The prop "at" isn't what its validator expects: got number 5.`) && said.includes(`The prop "list" expects an array, but got Object.`) && said.split(" | ").length == 2, said);

check("no errors", !errors.length, errors.join(" | "));
