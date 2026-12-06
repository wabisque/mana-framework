import { check } from "@mana-js/testing/check";
import { useDom } from "@mana-js/testing/dom";

const w = useDom('<main id="app"></main>', { url: "http://ledger.test/" });

const warnings = [], logs = []; console.warn = m => warnings.push(m);
console.group = (...a) => logs.push(["group", ...a]); console.log = (...a) => logs.push(["log", ...a]); console.groupEnd = () => logs.push(["end"]);
const out = []; const report = (...a) => out.push(a.join(" "));
const { createApp } = await import("@mana-js/runtime"); const { createStores, defineStore } = await import("@mana-js/store"); const { ref, reactive, computed } = await import("@mana-js/reactivity");

const take = () => warnings.splice(0).join(" | ");
const useSession = defineStore("session", () => {
  const _user = ref(null); const items = reactive([]); const user = computed(() => _user.value); const signedIn = computed(() => _user.value != null);
  return { _user, items, user, signedIn, signIn(email) { _user.value = { email }; } };
});
let session;
const app = createApp({ setup() { session = useSession(); return { session }; }, template: `<p id="p">{{ session.user?.email ?? "nobody" }}</p>` }).use(createStores());
app.mount("#app");
const p = () => document.getElementById("p").textContent;
check("__MANA__ is on the page", typeof globalThis.__MANA__?.stores == "function");
const found = __MANA__.stores();
const snap = found.session;
check("stores() returns each store's snapshot by name", snap?.id == "session" && Object.keys(found).join() == "session");
check("it logs them per app and per store", logs.some(l => l[0] == "group" && l[1] == "[mana] stores of the app on" && l[2] === document.getElementById("app")) && logs.some(l => l[0] == "group" && l[1] == "session") && logs.some(l => l[1] == "state" && l[2] === snap.state), JSON.stringify(logs.map(l => l.slice(0, 2))));
check("state shows private bindings; getters are separate", Object.keys(snap.state).join() == "_user,items" && Object.keys(snap.getters).join() == "user,signedIn" && snap.getters.signedIn === false, Object.keys(snap.state).join() + " / " + Object.keys(snap.getters).join());
session.signIn("wes@ledger.test");
check("the snapshot follows the store", snap.state._user?.email == "wes@ledger.test" && snap.getters.signedIn === true);
snap.state._user = { email: "ama@ledger.test" };
check("setting a ref in the console sets the store, and the page follows, private ones included", session.user?.email == "ama@ledger.test" && p() == "ama@ledger.test", p());
snap.state.items = [1]; snap.getters.signedIn = false;
const why = take();
check("objects and getters can't be replaced, with the reason", why.includes("isn't a ref") && why.includes("is a getter") && session.signedIn === true, why);
session.$reset();
check("a reset shows in the snapshot", snap.state._user === null && snap.getters.signedIn === false && p() == "nobody", p());
check("the same snapshot comes back next time", __MANA__.stores().session === snap);
app.unmount(); logs.length = 0;
__MANA__.stores();
check("an unmounted app is labelled", logs.some(l => l[0] == "group" && l[2] == "(an app that isn't mounted)"));
