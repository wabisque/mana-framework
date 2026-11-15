import { check } from "@mana-js/testing/check";
import { useDom } from "@mana-js/testing/dom";

const w = useDom('<main id="a1"></main><main id="a2"></main><main id="a3"></main><main id="a4"></main><main id="a5"></main><main id="a6"></main>', { url: "http://ledger.test/" });

const warnings = []; console.warn = m => warnings.push(m);
const { createApp } = await import("@mana-js/runtime"); const { createStores, defineStore } = await import("@mana-js/store"); const { ref, reactive, computed } = await import("@mana-js/reactivity");

const take = () => warnings.splice(0).join(" | ");
// each "page load" is a fresh app with fresh stores
const load = (use, id, template = `<i></i>`) => { let store; createApp({ setup() { store = use(); return { store }; }, template }).use(createStores()).mount("#" + id); return store; };

const useCart = defineStore("cart", () => {
  const owner = ref("wes"); const items = reactive([]); const prefs = reactive({ currency: "GHS" }); const count = computed(() => items.length);
  return { owner, items, prefs, count, add: name => items.push({ name }) };
}, { persist: true });
let cart = load(useCart, "a1");
check("nothing is saved until something changes", w.localStorage.getItem("mana:cart") == null);
cart.add("tea"); cart.owner = "ama"; cart.prefs.currency = "USD";
check("changes are saved to localStorage under mana:<id>, without computed values or actions", w.localStorage.getItem("mana:cart") == '{"owner":"ama","items":[{"name":"tea"}],"prefs":{"currency":"USD"}}', w.localStorage.getItem("mana:cart"));
cart = load(useCart, "a2", `<p id="p2">{{ store.owner }}:{{ store.count }}:{{ store.prefs.currency }}</p>`);
check("a reload puts it back: refs, arrays and objects, and the page shows it", cart.owner == "ama" && cart.items[0]?.name == "tea" && cart.prefs.currency == "USD" && document.getElementById("p2").textContent == "ama:1:USD", document.getElementById("p2").textContent);
cart.add("coffee");
check("restored objects stay reactive", document.getElementById("p2").textContent == "ama:2:USD");
cart.$reset();
check("$reset() saves the fresh state", w.localStorage.getItem("mana:cart") == '{"owner":"wes","items":[],"prefs":{"currency":"GHS"}}', w.localStorage.getItem("mana:cart"));

const useAuth = defineStore("auth", () => { const token = ref(null); const draft = ref(""); return { token, draft }; }, { persist: { storage: "session", key: "ledger-auth", pick: ["token"] } });
let auth = load(useAuth, "a3");
auth.token = "abc"; auth.draft = "unsaved";
check("pick keeps only what it names, in sessionStorage under its own key", w.sessionStorage.getItem("ledger-auth") == '{"token":"abc"}' && w.localStorage.getItem("ledger-auth") == null, w.sessionStorage.getItem("ledger-auth"));
w.sessionStorage.setItem("ledger-auth", '{"token":"xyz","draft":"sneaky"}');
auth = load(useAuth, "a4");
check("…and restores only that", auth.token == "xyz" && auth.draft == "");
take();

const useTags = defineStore("tags", () => ({ tags: reactive(new Map()) }), { persist: true });
const tags = load(useTags, "a5");
tags.tags.set("a", 1); tags.tags.set("b", 2);
check("a Map without hooks warns, once", take().split("which JSON can't keep").length == 2);
const useTags2 = defineStore("tags2", () => ({ tags: reactive(new Map()) }), { persist: { serialize: state => JSON.stringify({ tags: [...state.tags] }), deserialize: text => ({ tags: new Map(JSON.parse(text).tags) }) } });
const t1 = load(useTags2, "a6");
t1.tags.set("x", 1);
document.body.insertAdjacentHTML("beforeend", '<main id="a7"></main><main id="a8"></main><main id="a9"></main><main id="a10"></main>');
const t2 = load(useTags2, "a7");
check("serialize/deserialize carry a Map across", t2.tags.get("x") == 1 && !warnings.length, take());

w.localStorage.setItem("mana:cart", "{not json");
cart = load(useCart, "a8");
check("unreadable saved state warns and starts fresh", cart.owner == "wes" && take().includes("couldn't be read back"));
w.localStorage.setItem("mana:cart", '{"prefs":[1,2],"count":99}');
cart = load(useCart, "a9");
check("a saved value that doesn't fit warns; computed values are never restored", cart.count == 0 && cart.prefs.currency == "GHS" && take().includes('saved "prefs" doesn\'t fit'));
const full = { getItem: () => null, setItem: () => { throw new Error("quota"); } };
const useFull = defineStore("full", () => ({ n: ref(0) }), { persist: { storage: full } });
const f = load(useFull, "a10");
f.n = 1;
check("a storage that refuses warns, and the store carries on", f.n == 1 && take().includes("couldn't save its state"));
