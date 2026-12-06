import { check } from "@mana-js/testing/check";
import { useDom } from "@mana-js/testing/dom";

const w = useDom('<main id="app"></main>', { url: "http://ledger.test/" });

const warnings = [], errors = []; console.warn = m => warnings.push(m); console.error = (m, e) => errors.push(`${m} ${e?.message ?? ""}`);
const { createApp, onMounted, onUnmounted } = await import("@mana-js/runtime"); const { ref, effect } = await import("@mana-js/reactivity"); const { createStores, defineStore } = await import("@mana-js/store");

const log = [];
const tick = ref(0);
const Leaf = { props: { id: { type: String } }, setup(props) {
  onMounted(() => log.push(`mounted ${props.id} ${document.getElementById(props.id)?.isConnected ? "in page" : "NOT in page"}`));
  onUnmounted(() => log.push(`unmounted ${props.id} ${document.getElementById(props.id) ? "STILL in page" : "out of page"}`));
  onMounted(() => { effect(() => { tick.value; log.push(`effect ${props.id}`); }); });
  return {};
}, template: `<span :id="id">{{ id }}</span>` };
const show = ref(false), items = ref(["r1", "r2"]), which = ref("A"), boom = ref(false);
const A = { components: { Leaf }, template: `<Leaf id="dynA" />` }, B = { components: { Leaf }, template: `<Leaf id="dynB" />` };
const Thrower = { setup() { onMounted(() => { throw new Error("bad"); }); onMounted(() => log.push("after a throw")); return {}; }, template: `<i></i>` };
const Parent = { components: { Leaf, A, B, Thrower }, setup() {
  onMounted(() => log.push("mounted parent"));
  onUnmounted(() => log.push("unmounted parent"));
  return { show, items, which, boom, comp: () => which.value == "A" ? A : B };
}, template: `<div>
  <Leaf id="a" /><section><Leaf id="b" /></section>
  <div m-if="show"><Leaf id="late" /></div>
  <Leaf m-for="id in items" :key="id" :id="id" />
  <Component :is="comp()" />
  <Teleport to="body"><Leaf id="tele" /></Teleport>
  <Thrower m-if="boom" />
</div>` };
const app = createApp(Parent);
app.mount("#app");
check("onMounted runs once the DOM is in the page, inner components first, the parent last", log.filter(l => l.startsWith("mounted")).join(" | ") == "mounted a in page | mounted b in page | mounted r1 in page | mounted r2 in page | mounted dynA in page | mounted tele in page | mounted parent", log.filter(l => l.startsWith("mounted")).join(" | "));
log.length = 0;
show.value = true;
check("a component in an m-if branch shown later, inside an element, is mounted then", log.includes("mounted late in page"), log.join(" | "));
log.length = 0;
items.value = ["r1", "r3", "r2"];
check("a new m-for row is mounted; kept rows aren't again", log.filter(l => l.startsWith("mounted")).join() == "mounted r3 in page", log.join(" | "));
log.length = 0;
which.value = "B";
check("<Component :is> swapping: the old one unmounts, the new one mounts", log.includes("unmounted dynA out of page") && log.includes("mounted dynB in page"), log.join(" | "));
log.length = 0;
tick.value++;
const effectsBefore = log.filter(l => l.startsWith("effect")).length;
show.value = false;
log.length = 0;
tick.value++;
check("an effect made in onMounted belongs to the component and stops with it", effectsBefore > 0 && !log.includes("effect late"), log.join(" | "));
log.length = 0;
items.value = ["r1"];
check("onUnmounted runs after the DOM is out", log.join(" | ") == "unmounted r3 out of page | unmounted r2 out of page", log.join(" | "));
log.length = 0;
boom.value = true;
check("a hook that throws is reported, and the next one still runs", log.includes("after a throw") && errors.some(e => e.includes("onMounted() hook of <Thrower> threw")), errors.join());
log.length = 0;
app.unmount();
check("unmounting the app runs onUnmounted, inner components first", log.at(-1) == "unmounted parent" && log.includes("unmounted a out of page") && log.includes("unmounted tele out of page") && log.indexOf("unmounted a out of page") < log.indexOf("unmounted parent"), log.join(" | "));
onMounted(() => {});
const useS = defineStore("s", () => { onUnmounted(() => {}); return {}; });
document.body.insertAdjacentHTML("beforeend", '<main id="two"></main>');
createApp({ setup() { useS(); return {}; }, template: `<i></i>` }).use(createStores()).mount("#two");
check("outside a component's setup (plain code, a store) they warn", warnings.filter(m => m.includes("only works in a component's setup()")).length == 2, warnings.join(" | "));
