import { check } from "@mana-js/testing/check";
import { useDom } from "@mana-js/testing/dom";

const w = useDom('<main id="app"></main><main id="two"></main>');

const warnings = []; console.warn = m => warnings.push(m);
const { createApp, provide, inject, injectionKey, defineComponent } = await import("@mana-js/runtime"); const { ref } = await import("@mana-js/reactivity");

const take = () => warnings.splice(0).join(" | ");

// --- provide / inject
const THEME = injectionKey("theme"), USER = injectionKey("user"), NONE = injectionKey("none");
const seen = {};
const Leaf = { props: { id: { type: String } }, setup(props) { seen[props.id] = { theme: inject(THEME), user: inject(USER, "anon") }; return {}; }, template: `<i></i>` };
const Middle = { components: { Leaf }, setup() { provide(THEME, "dark"); seen.middleOwn = inject(THEME); return {}; }, template: `<div><Leaf id="deep" /></div>` };
const shown = ref(false);
const Root = { components: { Middle, Leaf }, setup() { return { shown }; }, template: `<section><Middle /><Leaf id="sibling" /><Leaf m-if="shown" id="late" /></section>` };
const plugin = { install(app) { app.provide(USER, "wes"); app.component("Badge", { template: `<b class="badge">b</b>` }); } };
const app = createApp({ components: { Root }, template: `<Root /><Badge />` }).use(plugin);
app.use(plugin);
check("using a plugin twice warns", take().includes("already installed"));
app.provide(THEME, "light").mount("#app");
check("app.provide reaches any depth", seen.sibling?.user == "wes" && seen.deep?.user == "wes", JSON.stringify(seen));
check("nearest provider wins", seen.deep?.theme == "dark" && seen.sibling?.theme == "light", JSON.stringify(seen));
check("a component sees what it provided itself", seen.middleOwn == "dark");
check("plugin registers a global component", document.querySelector("#app .badge") != null);
shown.value = true;
check("a component created later (m-if) still finds the provider", seen.late?.theme == "light" && seen.late?.user == "wes", JSON.stringify(seen.late));
const C2 = { setup() { seen.none = inject(NONE); seen.noneFallback = inject(NONE, 42); return {}; }, template: `<p></p>` };
createApp(C2).mount("#two");
check("missing key: undefined with a warning, or the fallback quietly", seen.none === undefined && seen.noneFallback === 42 && take().split("Nothing provides").length == 2, JSON.stringify(seen));
inject(THEME); provide(THEME, 1);
check("outside setup both warn", take().match(/only works/g)?.length == 2);
app.unmount(); document.getElementById("two").textContent = "";

// --- <component :is>
let made = 0; const disposedRuns = [];
const tick = ref(0);
const A = defineComponent({ props: { label: { type: String } }, emits: ["pick"], setup(props, { emit }) { made++; return { label: () => props.label, pick: () => emit("pick", "a"), theme: inject(THEME, "?"), tick }; }, template: `<div class="a" @click="pick">A:{{ label() }}:{{ theme }}:{{ tick }}<slot name="action"></slot><slot></slot></div>` });
const B = { setup() { made++; return {}; }, template: `<span class="b">B<slot></slot></span>` };
const TextField = { template: `<label class="tf">tf</label>` };
const current = ref(A), label = ref("one"), picked = [], cls = ref("x");
const Shell = { template: `<component :is="view" class="shell"></component>`, props: { view: {} } };
const Host = {
  components: { TextField, Shell },
  setup() { provide(THEME, "host"); return { current, label, onPick: v => picked.push(v), named: ref("TextField"), cls, B }; },
  template: `<div id="h"><p>before</p><component :is="current" :label="label" @pick="onPick"><template #action><em>act</em></template>body</component><p>after</p><component :is="named"></component><Shell :view="B" :class="cls" /></div>`,
};
createApp(Host).mount("#app");
const h = () => document.getElementById("h");
let a = h().querySelector(".a");
check("renders the definition with props, slots and an injected value", a?.textContent == "A:one:host:0actbody", a?.textContent);
check("keeps its place among siblings", [...h().children].map(e => e.className || e.tagName).slice(0, 3).join() == "P,a,P", [...h().children].map(e => e.className || e.tagName).join());
a.dispatchEvent(new w.Event("click"));
check("listeners on the tag reach emit()", picked.join() == "a");
label.value = "two";
check("props stay live", h().querySelector(".a")?.textContent.startsWith("A:two"));
const before = made;
current.value = A;
check("same definition: nothing rebuilt", made == before);
current.value = B;
check("swaps to another component, in place", h().querySelector(".a") == null && h().children[1]?.className == "b" && h().children[1]?.textContent == "Bbody", h().innerHTML);
tick.value++;
check("the old one's effects are gone", made == before + 1 && !h().innerHTML.includes("A:"));
current.value = "button";
check("an HTML tag's name renders that element, with its children", h().children[1]?.tagName == "BUTTON" && h().children[1]?.textContent.includes("body"), h().children[1]?.outerHTML);
current.value = "text-field";
check("a registered name (kebab-case) renders the component", h().children[1]?.className == "tf", h().children[1]?.outerHTML);
current.value = null;
check("null renders nothing; the anchor keeps the place", [...h().children].map(e => e.tagName).slice(0, 2).join() == "P,P");
current.value = A;
check("and it comes back in the same place", h().children[1]?.className == "a");
check("a static name works", h().querySelector(".tf") != null);
const shell = h().querySelector(".b");
check("as a component's root, it takes what the component passes on", shell?.classList.contains("shell") && shell?.classList.contains("x"), shell?.outerHTML);
cls.value = "y";
check("and keeps it live", shell?.classList.contains("y") && !shell?.classList.contains("x"), shell?.className);
check("no warnings so far", warnings.length == 0, take());
current.value = "NotThere";
check("an unknown name warns and renders an element", take().includes("no component is registered") && h().children[1]?.tagName == "NOTTHERE");
current.value = 5;
check("a value that's neither warns and renders nothing", take().includes("needs a component or a name"));
take();
// --- artefacts in PascalCase, resolved before elements and components
document.body.insertAdjacentHTML("beforeend", '<main id="pc"></main>');
const Card = { components: { Slot: { template: `<b>impostor</b>` } }, template: `<section class="card"><Slot name="title" /><Slot>fallback</Slot></section>` };
const showMore = ref(true);
const PC = {
  components: { Card, B },
  setup() { return { showMore, B }; },
  template: `<div id="pcr"><Card><Template #title><h2>T</h2></Template>body</Card><Template m-if="showMore"><i>1</i><i>2</i></Template><Component :is="B">in</Component><component is="B"></component><Card><template #title><h3>t</h3></template></Card></div>`,
};
createApp(PC).mount("#pc");
const pcr = document.getElementById("pcr");
check("<Slot> and <Template #name> work in PascalCase, and a component named Slot can't shadow it", pcr.querySelector(".card")?.innerHTML == "<h2>T</h2>body", pcr.querySelector(".card")?.innerHTML);
check("<Template m-if> groups nodes", pcr.querySelectorAll("i").length == 2);
showMore.value = false;
check("…and hides them", pcr.querySelectorAll("i").length == 0);
check("<Component :is> renders, and lowercase <component> still works", pcr.querySelectorAll("span.b").length == 2 && pcr.querySelector("span.b")?.textContent == "Bin", pcr.innerHTML);
check("lowercase <template #name> still works", pcr.querySelectorAll(".card")[1]?.innerHTML == "<h3>t</h3>fallback", pcr.querySelectorAll(".card")[1]?.innerHTML);
check("no warnings with PascalCase artefacts", warnings.length == 0, take());
