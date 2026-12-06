import { check } from "@mana-js/testing/check";
import { useDom } from "@mana-js/testing/dom";

const w = useDom('<main id="app"></main><main id="two"></main>', { url: "http://ledger.test/" });

const warnings = []; console.warn = m => warnings.push(m);
const { createApp, inject, injectionKey } = await import("@mana-js/runtime"); const { createStores, defineStore } = await import("@mana-js/store"); const { ref, reactive, computed, effect, readonly, isReadonly } = await import("@mana-js/reactivity");

const take = () => warnings.splice(0).join(" | ");
const tick = ms => new Promise(r => setTimeout(r, ms));

const API = injectionKey("api");
let setups = 0, innerRuns = 0;
const useCounter = defineStore("counter", () => {
  setups++;
  const count = ref(0);
  const items = reactive([{ name: "a" }]);
  const tags = reactive(new Map([["x", { on: true }]]));
  const prefs = reactive({ theme: { dark: false } });
  const double = computed(() => count.value * 2);
  const api = inject(API, "none");
  effect(() => { count.value; innerRuns++; });
  function increment() { count.value++; }
  async function later() { await tick(5); count.value += 10; items.push({ name: "b" }); prefs.theme.dark = true; tags.get("x").on = false; }
  return { count, items, tags, prefs, double, api, increment, later, $secret: 1 };
});
const useLabel = defineStore("label", () => { const counter = useCounter(); return { text: computed(() => `count is ${counter.count}`) }; });

let a, b;
const A = { setup() { a = useCounter(); return { counter: a, label: useLabel() }; }, template: `<p id="a">{{ counter.count }}/{{ counter.double }}/{{ label.text }}/{{ counter.prefs.theme.dark }}</p>` };
const B = { setup() { b = useCounter(); return { counter: b }; }, template: `<button id="b" @click="counter.increment()">+</button>` };
const app = createApp({ components: { A, B }, template: `<A /><B />` });
const stores = createStores();
app.provide(API, "real").use(stores).mount("#app");
const p = () => document.getElementById("a").textContent;
check("one instance per app, built once, setup ran in the app's context (inject)", a === b && setups == 1 && a.api == "real", `${a === b} ${setups} ${a.api}`);
check("$-names are Mana's: warned and hidden", take().includes('"$secret" is hidden') && a.$secret === undefined && a.$id == "counter");
check("state reads as values; computed getters; a store can use another", p() == "0/0/count is 0/false", p());
document.getElementById("b").dispatchEvent(new w.Event("click"));
check("an action writes, and the page follows", p() == "1/2/count is 1/false", p());
a.count = 5;
check("setting a ref from outside sets it, and the page follows", a.count == 5 && p() == "5/10/count is 5/false" && !warnings.length, p() + take());
a.count = 1;
a.items[0].name = "z"; a.items.push({ name: "q" }); a.prefs.theme.dark = true; a.tags.get("x").on = false;
check("a reactive object's insides can be changed from outside, and stay reactive", a.items.length == 2 && a.items[0].name == "z" && p().endsWith("/true") && a.tags.get("x").on === false, p());
a.double = 3; a.items = []; a.increment = null; a.nope = 1;
const why = take();
check("a computed value, an object, an action or an unknown name can't be set, with a reason", a.double == 2 && a.items.length == 2 && typeof a.increment == "function" && why.includes("is a computed value") && why.includes("isn't a ref") && why.includes("is an action") && why.includes("isn't one of its bindings"), why);
a.$reset(); take();
await a.later();
check("an async action can still write after an await", a.count == 10 && a.items.length == 2 && a.prefs.theme.dark === true && a.tags.get("x").on === false && p() == "10/20/count is 10/true", p());
const { increment } = a;
const runsBefore = innerRuns;
a.$reset();
check("$reset() runs setup again, and the page follows", setups == 3 && a.count == 0 && a.items.length == 1 && p() == "0/0/count is 0/false", p());
increment();
check("an action taken out before $reset() still works after", a.count == 1 && p().startsWith("1/2"), p());
const inner = innerRuns;
check("the old setup's effects stopped", inner == runsBefore + 1 + 1, `${runsBefore} -> ${inner}`);
check("Object.keys and `in` see the bindings", Object.keys(a).join() == "count,items,tags,prefs,double,api,increment,later" && "count" in a && !("nope" in a), Object.keys(a).join());
take();

// second app: its own instance
let other;
createApp({ setup() { other = useCounter(); return {}; }, template: `<i></i>` }).use(createStores()).mount("#two");
check("another app gets its own instance", other !== a && other.count == 0 && other.api == "none");
let threw = null; try { useCounter(); } catch(e) { threw = e.message; }
check("outside an app it throws", threw?.includes("needs app.use(createStores())"), threw);
take();
const useImpostor = defineStore("counter", () => ({}));
threw = null; try { createApp({ setup() { useImpostor(); return {}; }, template: `<i></i>` }).use(stores).mount("#two"); } catch(e) { threw = e.message; }
check("a registry belongs to one app", take().includes("already belong to an app"));
threw = null;
const ImpostorUser = { setup() { useImpostor(); return {}; }, template: `<i></i>` };
document.body.insertAdjacentHTML("beforeend", '<main id="three"></main>');
try { const s = createStores(); createApp({ components: { ImpostorUser, A }, template: `<A /><ImpostorUser />` }).use(s).mount("#three"); } catch(e) { threw = e.message; }
check("two stores can't share a name", threw?.includes('Two different stores are named "counter"'), threw);
const d = new Date(); check("readonly() leaves Dates and primitives alone", readonly(d) === d && readonly(3) === 3);
// a store that keeps its state to its actions, through readonly() and computed()
const useGuarded = defineStore("guarded", () => { const list = reactive([{ n: 1 }]); const count = ref(0); return { list: readonly(list), count: computed(() => count.value), add() { list.push({ n: 2 }); count.value++; } }; });
let gs; document.body.insertAdjacentHTML("beforeend", '<main id="four"></main>');
createApp({ setup() { gs = useGuarded(); return {}; }, template: `<i></i>` }).use(createStores()).mount("#four");
take(); gs.list.push({ n: 9 }); gs.list[0].n = 5; gs.count = 7;
const blocked = take();
gs.add();
check("…and stays read-only from outside, while its own actions write", gs.list.length == 2 && gs.list[0].n == 1 && gs.count == 1 && isReadonly(gs.list) && blocked.includes("read-only here") && blocked.includes("is a computed value"), blocked);
take();

// --- step 2: $subscribe and $onAction
const errs = []; console.error = (m, e) => errs.push(`${m} ${e?.message ?? ""}`);
const useCart = defineStore("cart", () => {
  const items = reactive([]); const owner = ref("wes"); const total = computed(() => items.length);
  function add(name) { items.push({ name }); }
  function rename(name) { owner.value = name; items.forEach(i => i.by = name); }
  async function checkout(ok) { await tick(5); if(!ok) throw new Error("declined"); items.length = 0; return "paid"; }
  function boom() { throw new Error("boom"); }
  return { items, owner, total, add, rename, checkout, boom };
});
const showWatcher = ref(true); let cart; const seen = [], inComponent = [], actions = [];
const Watcher = { setup() { useCart().$subscribe(state => inComponent.push(state.items.length)); useCart().$onAction(({ name }) => inComponent.push(name)); return {}; }, template: `<i></i>` };
document.body.insertAdjacentHTML("beforeend", '<main id="five"></main>');
createApp({ components: { Watcher }, setup() { cart = useCart(); return { showWatcher }; }, template: `<Watcher m-if="showWatcher" />` }).use(createStores()).mount("#five");
const stop = cart.$subscribe(state => seen.push(JSON.stringify(state)));
check("subscribing doesn't call back at once", seen.length == 0);
cart.add("tea");
check("a change calls back with the state: refs as values, no computed values or actions", seen.at(-1) == '{"items":[{"name":"tea"}],"owner":"wes"}', seen.at(-1));
cart.items[0].name = "coffee";
check("a change deep inside the state counts", seen.at(-1)?.includes("coffee"));
cart.owner = "ama";
check("so does setting a ref from outside", seen.at(-1)?.includes('"owner":"ama"'));
const before = seen.length;
cart.$reset();
check("and $reset()", seen.length == before + 1 && seen.at(-1) == '{"items":[],"owner":"wes"}', seen.at(-1));
cart.add("x");
check("after a reset it follows the new state", seen.at(-1)?.includes('"x"'));
const offAction = cart.$onAction(({ name, args, after, onError }) => { actions.push(`${name}(${args.join()})`); after(r => actions.push(`${name} → ${r}`)); onError(e => actions.push(`${name} ✗ ${e.message}`)); });
cart.rename("kofi");
check("$onAction hears a sync action, then its result", actions.join(" | ") == "rename(kofi) | rename → undefined", actions.join(" | "));
actions.length = 0;
const paid = await cart.checkout(true);
check("an async action's after waits for its promise, and the caller still gets the result", paid == "paid" && actions.join(" | ") == "checkout(true) | checkout → paid", actions.join(" | "));
actions.length = 0;
let caught = null; try { await cart.checkout(false); } catch(e) { caught = e.message; }
check("a rejection reaches onError and the caller", caught == "declined" && actions.at(-1) == "checkout ✗ declined", actions.join(" | "));
caught = null; try { cart.boom(); } catch(e) { caught = e.message; }
check("so does a sync throw", caught == "boom" && actions.at(-1) == "boom ✗ boom");
check("listeners in a component heard it all", inComponent.includes("rename") && inComponent.includes(0), JSON.stringify(inComponent));
showWatcher.value = false;
const heard = inComponent.length;
cart.add("y");
check("…and stop when the component goes away", inComponent.length == heard, JSON.stringify(inComponent));
stop(); offAction();
const count = seen.length, acted = actions.length;
cart.add("z");
check("the returned functions stop listening", seen.length == count && actions.length == acted);
const offBad = cart.$subscribe(() => { throw new Error("bad subscriber"); });
const offBadAction = cart.$onAction(() => { throw new Error("bad listener"); });
cart.add("w");
check("a throwing subscriber or listener is reported, and the action still runs", cart.items.length == 3 && errs.some(e => e.includes("subscriber") && e.includes("bad subscriber")) && errs.some(e => e.includes("action listener")), errs.join(" | "));
offBad(); offBadAction();

// --- private `_` bindings
const usePriv = defineStore("priv", () => { const _secret = ref(1); const shown = computed(() => _secret.value * 10); return { _secret, shown, bump() { _secret.value++; } }; });
let priv; document.body.insertAdjacentHTML("beforeend", '<main id="six"></main>');
createApp({ setup() { priv = usePriv(); return {}; }, template: `<i></i>` }).use(createStores()).mount("#six");
const privSeen = []; priv.$subscribe(state => privSeen.push(state._secret));
check("a `_` binding is hidden from outside", priv._secret === undefined && !("_secret" in priv) && Object.keys(priv).join() == "shown,bump", Object.keys(priv).join());
take(); priv._secret = 5;
check("…can't be set from outside, with the reason", priv.shown == 10 && take().includes("is private to the store"));
priv.bump();
check("…but is still state for $subscribe()", priv.shown == 20 && privSeen.join() == "2", privSeen.join());
