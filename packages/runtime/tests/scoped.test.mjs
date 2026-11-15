import { check } from "@mana-js/testing/check";
import { useDom } from "@mana-js/testing/dom";

useDom('<main id="app"></main><aside id="side"></aside>');

const warnings = [], errors = []; console.warn = m => warnings.push(m); console.error = (m, e) => errors.push(`${m} ${e?.message ?? ""}`);
const { createApp } = await import("@mana-js/runtime"); const { ref } = await import("@mana-js/reactivity");
// A component's mark is its `mark`, as the compiler gives it (F3); these are named for who they belong to.
// `data-m-app` is the mount target's own (R1), not a mark. Changes show at once: effects run as state changes.
const PARENT = "data-m-parent", CHILD = "data-m-child", GRAND = "data-m-grand";
let app = null;
const mount = definition => { app?.unmount(); app = createApp(definition); app.mount("#app"); return document.querySelector("#app"); };
const marks = element => element ? [...element.attributes].map(attribute => attribute.name).filter(name => name.startsWith("data-m-") && name != "data-m-app").sort().join() || "none" : "missing";
const $ = selector => document.querySelector(selector);

// ---------- A component's own elements ----------
let root = mount({ mark: PARENT, setup: () => ({ on: ref(true), rows: [1, 2] }), template: `<section><h2 :class="{ on }">Title</h2><p m-if="on">Shown</p><ul><li m-for="row in rows">{{ row }}</li></ul><svg viewBox="0 0 2 2"><circle r="1" /></svg></section>` });
check("every element its template makes carries its mark: nested, m-if, m-for and SVG ones", ["section", "h2", "p", "ul", "svg", "circle"].every(tag => marks($(`#app ${tag}`)) == PARENT) && [...root.querySelectorAll("li")].every(li => marks(li) == PARENT), root.innerHTML);
check("…with no value, and nothing else changed", $("#app h2").getAttribute(PARENT) == "" && $("#app h2").className == "on" && $("#app circle").namespaceURI == "http://www.w3.org/2000/svg");
check("…not the mount target, which isn't its", marks(root) == "none");
root = mount({ template: `<section><p>Plain</p></section>` });
check("a component without a mark marks nothing", marks($("#app section")) == "none" && marks($("#app p")) == "none");

// ---------- A child's root ----------
const Card = { mark: CHILD, template: `<article class="card"><h3>Card</h3><slot></slot></article>` };
root = mount({ mark: PARENT, components: { Card }, template: `<div class="page"><Card><b>given</b></Card></div>` });
check("a child's root carries its own mark and its parent's; inside it, only its own", marks($("#app article")) == `${CHILD},${PARENT}` && marks($("#app h3")) == CHILD, root.innerHTML);
check("slot content is the parent's: its mark, not the child's", marks($("#app b")) == PARENT);
const Plain = { template: `<article><h3>Plain</h3></article>` };
mount({ mark: PARENT, components: { Plain }, template: `<div><Plain /></div>` });
check("an unscoped child's root carries the parent's mark alone", marks($("#app article")) == PARENT && marks($("#app h3")) == "none");
const Field = { mark: CHILD, inheritAttrs: false, setup: (_, { attrs }) => ({ seen: Object.keys(attrs).join() }), template: `<label class="field"><input m-bind="$attrs"><span>{{ seen }}</span></label>` };
mount({ mark: PARENT, components: { Field }, template: `<Field placeholder="Name" />` });
check("inheritAttrs: false doesn't stop it: the root, not where $attrs goes, and $attrs doesn't hold it", marks($("#app label")) == `${CHILD},${PARENT}` && marks($("#app input")) == CHILD && $("#app input").placeholder == "Name" && $("#app span").textContent == "placeholder", $("#app").innerHTML);
warnings.length = 0;
const Pair = { mark: CHILD, template: `<dt>Term</dt>\n<dd><i>Detail</i></dd>` };
mount({ mark: PARENT, components: { Pair }, template: `<dl><Pair /></dl>` });
check("several roots: each carries the parent's mark too, with no warning", marks($("#app dt")) == `${CHILD},${PARENT}` && marks($("#app dd")) == `${CHILD},${PARENT}` && marks($("#app i")) == CHILD && !warnings.length, warnings.join());

// ---------- Roots that come and go ----------
const shown = ref(true), rows = ref(["a", "b"]);
const Toggle = { mark: CHILD, setup: () => ({ shown }), template: `<p m-if="shown">Yes</p><p m-else class="no">No</p>` };
const Rows = { mark: CHILD, setup: () => ({ rows }), template: `<li m-for="row in rows">{{ row }}</li>` };
mount({ mark: PARENT, components: { Toggle, Rows }, template: `<div><Toggle /><ul><Rows /></ul></div>` });
check("an m-if root: the branch shown carries both", marks($("#app div > p")) == `${CHILD},${PARENT}`);
shown.value = false;
check("…and the other branch, once it's shown", marks($("#app .no")) == `${CHILD},${PARENT}`, $("#app div").innerHTML);
rows.value = ["a", "b", "c"];
check("an m-for root: every row, those added later too", [...document.querySelectorAll("#app li")].map(marks).join(" | ") == [CHILD, CHILD, CHILD].map(() => `${CHILD},${PARENT}`).join(" | "), [...document.querySelectorAll("#app li")].map(marks).join(" | "));

// ---------- Chains ----------
const Inner = { mark: GRAND, template: `<span class="inner"><em>deep</em></span>` };
const Outer = { mark: CHILD, components: { Inner }, template: `<Inner />` };
mount({ mark: PARENT, components: { Outer }, template: `<div><Outer /></div>` });
check("a child whose root is a component: that component's root carries all three", marks($("#app .inner")) == `${CHILD},${GRAND},${PARENT}` && marks($("#app em")) == GRAND, marks($("#app .inner")));
const Wrapped = { mark: CHILD, components: { Inner }, template: `<div class="wrap"><Inner /></div>` };
mount({ mark: PARENT, components: { Wrapped }, template: `<Wrapped />` });
check("a component inside the child's root element: only the child's mark reaches it, not the parent's", marks($("#app .wrap")) == `${CHILD},${PARENT}` && marks($("#app .inner")) == `${CHILD},${GRAND}`, marks($("#app .inner")));
const page = ref("Card");
const View = { setup: () => ({ page }), components: { Card, Plain }, template: `<Component :is="page" />` };
mount({ mark: PARENT, components: { View }, template: `<main class="layout"><View /></main>` });
check("through <Component :is>, as a page under <RouterView>: the page's root carries the layout's mark", marks($("#app article")) == `${CHILD},${PARENT}`, $("#app main").innerHTML);
page.value = "Plain";
check("…the next page too", marks($("#app article")) == PARENT, $("#app main").innerHTML);

// ---------- Teleport ----------
const Modal = { mark: CHILD, template: `<Teleport to="#side"><div class="modal"><p>Hi</p></div></Teleport>` };
mount({ mark: PARENT, components: { Modal }, template: `<section><Modal /></section>` });
check("what a Teleport at the root moves away carries only its component's mark", marks($("#side .modal")) == CHILD && marks($("#side p")) == CHILD, $("#side").innerHTML);

app.unmount();
check("no warnings or errors", !warnings.length && !errors.length, [...warnings, ...errors].join(" | "));
