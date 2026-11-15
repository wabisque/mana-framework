import { check } from "@mana-js/testing/check";
import { useDom } from "@mana-js/testing/dom";

const w = useDom('<main id="app"></main>', { url: "http://ledger.test/settings/profile" });

const warnings = [], errors = []; console.warn = m => warnings.push(m); console.error = (m, e) => errors.push(`${m} ${e?.message ?? ""}`);
const { createApp, onMounted, onUnmounted } = await import("@mana-js/runtime"); const { createRouter, onBeforeRouteLeave, onBeforeRouteUpdate, useRoute } = await import("@mana-js/router"); const { ref } = await import("@mana-js/reactivity");

const take = () => warnings.splice(0).join(" | ");
const tick = (ms = 20) => new Promise(r => setTimeout(r, ms));

// ---------- C18: leave and update guards ----------
const log = [];
let answer = true;
const dirty = ref(false);
const Field = { setup() { onBeforeRouteLeave((to, from) => { log.push(`field leaves ${from.path}→${to.path}`); return true; }); return {}; }, template: `<i></i>` };
const Profile = { components: { Field }, setup() {
  onBeforeRouteLeave((to, from) => { log.push(`profile leave ${from.path}→${to.path}`); return dirty.value ? answer : true; });
  onBeforeRouteUpdate(to => { log.push(`profile update ${to.fullPath}`); });
  return {};
}, template: `<p class="profile">Profile <Field /></p>` };
const Books = { template: `<p class="books">Books</p>` };
const Edit = { setup() { const route = useRoute(); onBeforeRouteUpdate((to, from) => { log.push(`edit update ${from.params.id}→${to.params.id}`); return answer; }); onBeforeRouteLeave(() => { log.push("edit leave"); }); return { route }; }, template: `<p class="edit">Edit {{ route.params.id }}</p>` };
const Layout = { setup() { onBeforeRouteUpdate(to => { log.push(`layout update ${to.path}`); }); onBeforeRouteLeave(() => { log.push("layout leave"); }); return {}; }, template: `<div class="layout"><RouterView /></div>` };
const Outside = { template: `<p class="outside">Outside</p>` };

const router = createRouter({ routes: [
  { path: "/settings", component: Layout, children: [
    { path: "profile", component: Profile },
    { path: "books", component: Books },
    { path: "edit/{id}", component: Edit },
  ] },
  { path: "/outside", component: Outside },
] });
router.beforeEach((to, from) => { log.push(`beforeEach ${to.path}`); });
const root = document.getElementById("app");
createApp({ template: `<RouterView />` }).use(router).mount(root);
await router.isReady(); await tick();
check("the page shows", !!root.querySelector(".profile"));

log.length = 0;
await router.push("/settings/books");
check("leaving a page runs its leave guards (the page's, in the order they were added), then beforeEach, then the layout's update guard", log.join(" | ") == "profile leave /settings/profile→/settings/books | field leaves /settings/profile→/settings/books | beforeEach /settings/books | layout update /settings/books", log.join(" | "));
check("…and it left", !!root.querySelector(".books"));

await router.push("/settings/profile"); await tick();
dirty.value = true; answer = false; log.length = 0;
const moved = await router.push("/settings/books");
check("a guard giving false keeps the page", moved === false && !!root.querySelector(".profile") && router.route.path == "/settings/profile" && !log.some(entry => entry.startsWith("beforeEach")), log.join(" | "));

let release;
answer = new Promise(resolve => { release = resolve; });
const pending = router.push("/settings/books");
await tick();
check("a promise waits (a dialog asking)", !!root.querySelector(".profile"));
release(true);
check("…and going on once it says yes", await pending === true && !!root.querySelector(".books"));

// The page's guard went with it: leaving Books asks Profile nothing.
log.length = 0; await router.push("/outside");
check("a gone page's guards are gone too", !log.some(entry => entry.includes("profile")) && log.includes("layout leave"), log.join(" | "));

// Update: same route, new params.
await router.push("/settings/edit/1"); await tick();
log.length = 0; answer = true;
await router.push("/settings/edit/2"); await tick();
check("new params run the page's update guard, not its leave guard", log.join(" | ") == "beforeEach /settings/edit/2 | layout update /settings/edit/2 | edit update 1→2" && root.querySelector(".edit").textContent == "Edit 2", log.join(" | "));
answer = false; log.length = 0;
check("an update guard can refuse too", await router.push("/settings/edit/3") === false && root.querySelector(".edit").textContent == "Edit 2");

// The back button: a refusal puts the URL back.
answer = true; await router.push("/settings/profile"); await tick();
dirty.value = true; answer = false;
log.length = 0;
w.history.back();
// jsdom's popstate is on a timer: wait until the page has been asked (a second at most), then for the URL.
for(const end = Date.now() + 1000; !log.length && Date.now() < end;) await tick();
await tick(60);
check("back, refused: the page and the URL stay", !!root.querySelector(".profile") && w.location.pathname == "/settings/profile", w.location.pathname);
answer = true; dirty.value = false;

// Called outside a page
createApp({ setup() { onBeforeRouteLeave(() => true); return {}; }, template: `<b></b>` }).mount(document.body.appendChild(document.createElement("div")));
check("outside a page it warns", take().includes("onBeforeRouteLeave() only works"));

// ---------- C19: :key outside m-for ----------
const made = [], gone = [];
const Counter = { props: { label: String }, setup(props) { const count = ref(0); made.push(props.label); onMounted(() => made.push(`mounted ${props.label}`)); onUnmounted(() => gone.push(props.label)); return { count }; }, template: `<button class="counter" @click="count++">{{ label }} {{ count }}</button>` };
const org = ref(1), other = ref(0);
const host = document.body.appendChild(document.createElement("div"));
createApp({ components: { Counter }, setup: () => ({ org, other }), template: `<section><span>before</span><Counter :key="org" :label="'org ' + org + ' ' + other" /><input class="field" :key="'f' + org"><span>after</span></section>` }).mount(host);
const counter = () => host.querySelector(".counter");
counter().click(); counter().click();
host.querySelector(".field").value = "typed";
check("a keyed component renders, and is mounted", counter().textContent == "org 1 0 2" && made.join() == "org 1 0,mounted org 1 0", made.join());
other.value = 5;
check("a change that isn't the key updates it in place", counter().textContent == "org 1 5 2" && made.length == 2);
org.value = 2;
check("a new key rebuilds it: fresh state, the old one unmounted, the new one mounted", counter().textContent == "org 2 5 0" && gone.join() == "org 1 5" && made.slice(2).join() == "org 2 5,mounted org 2 5", `${made.join()} / ${gone.join()}`);
check("…an element too, in its place among its siblings", host.querySelector(".field").value == "" && [...host.querySelector("section").children].map(e => e.tagName).join() == "SPAN,BUTTON,INPUT,SPAN");
check("key isn't an attribute or a prop", !counter().hasAttribute("key") && !host.querySelector(".field").hasAttribute("key"));

// RouterView keyed: kept pages are dropped.
const pageMade = [];
const Kept = { name: "Kept", setup() { const n = ref(0); pageMade.push("kept"); return { n }; }, template: `<p class="kept" @click="n++">kept {{ n }}</p>` };
const Other2 = { template: `<p class="other2">other</p>` };
w.history.replaceState(null, "", "/kept");
const router2 = createRouter({ routes: [{ path: "/kept", component: Kept }, { path: "/other", component: Other2 }] });
const org2 = ref("a");
const host2 = document.body.appendChild(document.createElement("div"));
createApp({ setup: () => ({ org2 }), template: `<RouterView keep-alive :key="org2" />` }).use(router2).mount(host2);
await router2.isReady(); await tick();
host2.querySelector(".kept").click();
await router2.push("/other"); await router2.push("/kept"); await tick();
check("kept alive across navigation", host2.querySelector(".kept").textContent == "kept 1" && pageMade.length == 1, host2.textContent);
org2.value = "b"; await tick();
check("a new key on the <RouterView> drops its kept pages", host2.querySelector(".kept").textContent == "kept 0" && pageMade.length == 2, host2.textContent);

check("no errors", !errors.length, errors.join(" | "));
check("no other warnings", !take(), take());
