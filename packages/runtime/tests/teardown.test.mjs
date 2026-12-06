// Taking things out, and moving rows, with as little DOM work as it takes (N5): an element leaves the page
// whole, without its insides removed one by one; a list moves only the rows that changed places, and
// drops every row in one go when they all go. What's taken out still stops: listeners, effects, hooks,
// teleported content.
import { check } from "@mana-js/testing/check";
import { useDom } from "@mana-js/testing/dom";

const w = useDom('<main id="app"></main><aside id="side"></aside>', { url: "http://ledger.test/" });

const warnings = []; console.warn = m => warnings.push(m);
const errors = []; console.error = (...m) => errors.push(m.join(" "));
const { batch, ref } = await import("@mana-js/reactivity"); const { createApp, onUnmounted } = await import("@mana-js/runtime");
const { longestIncreasingRun } = await import("#internal/list");

// ---------- The longest increasing run ----------
const run = values => [...longestIncreasingRun(values)].sort((a, b) => a - b).join(",");
check("longestIncreasingRun: the positions of a longest increasing run", run([4, 1, 2, 9, 3]) == "1,2,4", run([4, 1, 2, 9, 3]));
check("…all of a list in order, none of an empty one, one of a list in reverse", run([0, 1, 2, 3]) == "0,1,2,3" && run([]) == "" && run([3, 2, 1, 0]).split(",").length == 1);
check("…a swap of the second and the second-last leaves all but one of them", run([0, 8, 2, 3, 4, 5, 6, 7, 1, 9]).split(",").length == 8);

// ---------- Moving rows ----------
const rows = ref([]), clicks = ref(0), unmounted = ref(0), show = ref(true);
let nextId = 1;
const make = count => Array.from({ length: count }, () => ({ id: nextId++, label: `row ${nextId - 1}` }));
const Cell = { props: { row: Object }, setup(props) { onUnmounted(() => unmounted.value++); return { row: props.row }; }, template: `<span class="cell">{{ row.label }}</span>` };
const App = {
  components: { Cell },
  setup() { return { rows, clicks, show, pairs: rows }; },
  template: `<div id="root">
    <table><tbody><tr m-for="row in rows" :key="row.id" @click="clicks = clicks + 1"><td>{{ row.id }}</td><td><a><b>{{ row.label }}</b></a></td><td><Cell :row="row" /></td></tr></tbody></table>
    <dl><dt>first</dt><Template m-for="row in pairs" :key="row.id"><dt>{{ row.id }}</dt><dd>{{ row.label }}</dd></Template><dt>last</dt></dl>
    <section m-if="show"><p><em>inside</em></p><Teleport to="#side"><i class="away">away</i></Teleport></section>
  </div>`,
};
createApp(App).mount("#app");
const body = document.querySelector("tbody"), dl = document.querySelector("dl");
const ids = () => [...body.querySelectorAll("tr")].map(tr => tr.firstChild.textContent).join(",");
const pairIds = () => [...dl.querySelectorAll("dt")].map(dt => dt.textContent).join(",");
const expected = () => rows.value.map(row => row.id).join(",");
const watch = target => { const records = []; const observer = new w.MutationObserver(list => records.push(...list)); observer.observe(target, { childList: true, subtree: true }); return () => { records.push(...observer.takeRecords()); observer.disconnect(); return records; }; };
const moved = records => records.reduce((sum, record) => sum + record.addedNodes.length, 0);

rows.value = make(10);
const before = [...body.querySelectorAll("tr")];
let stop = watch(body);
// In one batch, as an event handler's writes are (R5).
batch(() => { const list = rows.value; const a = list[1]; list[1] = list[8]; list[8] = a; });
let records = stop();
check("a swap puts the rows in their new places", ids() == expected(), ids());
check("…moving the two swapped rows, not every row", moved(records.filter(record => record.target === body)) == 2, moved(records));
check("…and keeping every row's element", [...body.querySelectorAll("tr")].every(tr => before.includes(tr)));
check("…the same for a row that is a fragment (<Template m-for>)", pairIds() == "first," + expected() + ",last", pairIds());

stop = watch(body);
rows.value = rows.value.toReversed();
records = stop();
check("reversing: the right order, every element kept", ids() == expected() && [...body.querySelectorAll("tr")].every(tr => before.includes(tr)));
check("…and fragments in the right order", pairIds() == "first," + expected() + ",last", pairIds());

let seed = 7; const random = n => { seed = (seed * 16807) % 2147483647; return seed % n; };
let shuffled = true;
for(let round = 0; round < 25; round++) {
  const list = [...rows.value];
  for(let i = list.length - 1; i > 0; i--) { const j = random(i + 1); [list[i], list[j]] = [list[j], list[i]]; }
  if(round % 3 == 0) list.splice(random(list.length), 1);
  if(round % 4 == 0) list.splice(random(list.length + 1), 0, ...make(2));
  rows.value = list;
  if(ids() != expected() || pairIds() != "first," + expected() + ",last") shuffled = false;
}
check("25 shuffles, with rows dropped and added: always the right order, rows and fragments", shuffled, ids() + " / " + expected());

// Two writes outside a batch: for a moment two rows share a key (which warns), and neither may stay behind.
{ const list = rows.value; const a = list[2]; list[2] = list[5]; list[5] = a; }
check("a swap in two steps, outside a batch: the right order, no row left behind", ids() == expected() && body.querySelectorAll("tr").length == rows.value.length && pairIds() == "first," + expected() + ",last", ids() + " / " + expected());
check("…with a warning about the key two rows shared for a moment", warnings.splice(0).join(" ").includes("keys must be unique"));

// ---------- Taking things out ----------
const tr = body.querySelector("tr");
const inner = [...tr.querySelectorAll("*")];
const count = () => body.querySelectorAll("tr").length;
const cellsBefore = unmounted.value;
stop = watch(body);
rows.value = rows.value.slice(1);
records = stop();
check("removing a row takes out its element whole: one removal, none inside it", records.length == 1 && records[0].removedNodes[0] === tr, records.map(record => record.target.tagName + "-" + record.removedNodes.length).join(" "));
check("…its insides are still in it, off the page", inner.every(node => tr.contains(node)) && !tr.isConnected);
check("…its component's onUnmounted() ran", unmounted.value == cellsBefore + 1);
const clicksBefore = clicks.value;
tr.dispatchEvent(new w.Event("click"));
check("…and its listener is gone", clicks.value == clicksBefore);
body.querySelector("tr").dispatchEvent(new w.Event("click"));
check("…while a row still showing keeps its own", clicks.value == clicksBefore + 1);

const section = document.querySelector("section"), insideP = section.querySelector("p");
stop = watch(document.getElementById("root"));
show.value = false;
records = stop();
check("an m-if element goes whole too", records.length == 1 && records[0].removedNodes[0] === section && section.contains(insideP));
check("…and what it teleported leaves the target", document.querySelector("#side .away") == null, document.getElementById("side").innerHTML);

// ---------- Every row at once ----------
const anchors = () => [...body.childNodes].filter(node => node.nodeType == 8).length;
const left = count(), cells = unmounted.value;
rows.value = [];
check("clearing a list takes out every row", count() == 0 && body.childNodes.length == 1 && anchors() == 1, body.innerHTML.slice(0, 80));
check("…every row's component unmounted", unmounted.value == cells + left, `${unmounted.value - cells} of ${left}`);
check("…and the fragments' list leaves its neighbours alone", pairIds() == "first,last", pairIds());
rows.value = make(3);
check("…then it fills again, in order", ids() == expected() && pairIds() == "first," + expected() + ",last");

check("no warnings or errors", !warnings.length && !errors.length, [...warnings, ...errors].join(" | "));
