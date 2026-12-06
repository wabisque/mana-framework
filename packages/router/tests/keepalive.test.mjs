import { check } from "@mana-js/testing/check";
import { useDom } from "@mana-js/testing/dom";

const w = useDom('<main id="app"></main>', { url: "http://ledger.test/" });

const warnings = [], errors = []; console.warn = m => warnings.push(m); console.error = (m, e) => errors.push(`${m}${e?.message ? " " + e.message : ""}`);
const { createApp, defineComponent, onMounted, onUnmounted, onActivated, onDeactivated } = await import("@mana-js/runtime"); const { createRouter } = await import("@mana-js/router"); const { ref, effect } = await import("@mana-js/reactivity");

const take = () => [...warnings.splice(0), ...errors.splice(0)].join(" | ");
const wait = ms => new Promise(r => setTimeout(r, ms));

let log = [];
const ticks = ref(0);
const Child = defineComponent({ name: "Child", setup() { onActivated(() => log.push("child:on")); onDeactivated(() => log.push("child:off")); return {}; }, template: `<i>child</i>` });
const Page = name => defineComponent({
  name,
  components: { Child },
  setup() {
    const count = ref(0), seen = ref(0);
    effect(() => { seen.value = ticks.value; });
    onMounted(() => log.push(`${name}:mounted`));
    onUnmounted(() => log.push(`${name}:unmounted`));
    onActivated(() => log.push(`${name}:on`));
    onDeactivated(() => log.push(`${name}:off`));
    return { count, seen };
  },
  template: `<section class="${name}"><button @click="count = count + 1">{{ count }}</button><input class="field"><span class="seen">{{ seen }}</span><Child m-if="'${name}' == 'A'" /></section>`,
});
const A = Page("A"), B = Page("B"), C = Page("C");
const current = ref(A), include = ref(undefined), shown = ref(true);
const root = document.getElementById("app");
createApp({ setup: () => ({ current, include, shown }), template: `<KeepAlive m-if="shown" :include="include" :max="2"><Component :is="current" /></KeepAlive>` }).mount("#app");
const $ = s => root.querySelector(s);

check("<KeepAlive> renders what's inside it, in place; the first page mounts, then hears it's shown (inner first)", $(".A") != null && log.join() == "A:mounted,child:on,A:on", log.join());
const aSection = $(".A");
$(".A button").dispatchEvent(new w.Event("click")); $(".A .field").value = "typed";
log = [];
current.value = B;
check("leaving a kept page puts it away (out of the page, not unmounted) and it hears so, inner first", !$(".A") && $(".B") != null && log.join() == "child:off,A:off,B:mounted,B:on", log.join());
ticks.value = 7;
log = [];
current.value = A;
check("coming back shows the same page, as it was: its DOM, its state, what was typed", $(".A") === aSection && $(".A button").textContent == "1" && $(".A .field").value == "typed" && log.join() == "B:off,child:on,A:on", log.join());
check("a kept page kept running while away: its effect followed the change", $(".A .seen").textContent == "7");

log = [];
current.value = C;
check("max=2 (the page showing counts): a third page drops the least recently shown, B, for good", log.join() == "child:off,A:off,B:unmounted,C:mounted,C:on", log.join());
log = [];
current.value = A;
check("…the page shown again isn't the one dropped: A comes back as it was", log.join() == "C:off,child:on,A:on" && $(".A button").textContent == "1", log.join());
log = [];
current.value = B;
check("…and B is built afresh (C goes now)", log.join() == "child:off,A:off,C:unmounted,B:mounted,B:on" && $(".B button").textContent == "0", log.join());

log = [];
include.value = "A, C";
check("binding include: a kept page it still names stays", log.join() == "", log.join());
include.value = "A";
log = [];
current.value = A; current.value = B;
check("a page outside include is unmounted when left, and hears nothing of activation", log.join() == "B:unmounted,child:on,A:on,child:off,A:off,B:mounted", log.join());
log = [];
current.value = A;
check("…while A, included, comes back as it was", log.join() == "B:unmounted,child:on,A:on" && $(".A button").textContent == "1", log.join());

log = [];
include.value = ["B", "C"];
check("an array works too; the page showing isn't dropped, but is no longer kept", log.join() == "" && $(".A") != null, log.join());
current.value = B;
check("…so leaving it unmounts it (put away hooks don't run for a page that isn't kept)", log.join() == "A:unmounted,B:mounted,B:on", log.join());
include.value = undefined;
current.value = A;
log = [];
include.value = "A";
check("binding include drops a page put away that it no longer names (B: unmounted for good)", log.join() == "B:unmounted", log.join());

log = [];
shown.value = false;
check("taking the <KeepAlive> away: the page showing (kept) is put away, then unmounted", !$("section") && log.join() == "child:off,A:off,A:unmounted", log.join());
log = [];
shown.value = true; current.value = B; current.value = A; include.value = undefined; current.value = C;
log = [];
shown.value = false;
check("…and the pages it had put away are unmounted with it", log.join() == "C:off,C:unmounted,A:unmounted", log.join());
check("no warnings or errors so far", !take(), take());

// <RouterView keep-alive>
document.body.insertAdjacentHTML("beforeend", '<main id="r"></main>');
log = [];
const Layout = defineComponent({ name: "Layout", setup() { onActivated(() => log.push("Layout:on")); onMounted(() => log.push("Layout:mounted")); onUnmounted(() => log.push("Layout:unmounted")); return {}; }, template: `<div class="layout"><RouterView /></div>` });
const Dash = Page("Dash"), Other = Page("Other"), Inner1 = Page("Inner1"), Inner2 = Page("Inner2");
const router = createRouter({ routes: [
  { path: "/", name: "dash", component: Dash },
  { path: "/other", component: Other },
  { path: "/settings", component: Layout, children: [{ path: "", component: Inner1 }, { path: "two", component: Inner2 }] },
] });
const keep = ref("dash, /settings*");
createApp({ setup: () => ({ keep }), template: `<RouterView class="page" :keep-alive="keep" />` }).use(router).mount("#r");
await router.isReady();
const r = document.getElementById("r");
check("<RouterView keep-alive>: the app's first page hears it's shown; the tag's class still reaches the page", r.querySelector(".Dash.page") != null && log.join() == "Dash:mounted,Dash:on", log.join() + " " + r.innerHTML.slice(0, 80));
r.querySelector(".Dash button").dispatchEvent(new w.Event("click"));
const dash = r.querySelector(".Dash");
await router.push("/other"); await router.push("/");
check("a page picked by route name comes back as it was", r.querySelector(".Dash") === dash && r.querySelector(".Dash button").textContent == "1");
await router.push("/other"); const other = r.querySelector(".Other"); await router.push("/"); await router.push("/other");
check("a page it doesn't pick is rebuilt", r.querySelector(".Other") !== other);
log = [];
await router.push("/settings"); r.querySelector(".Inner1 button").dispatchEvent(new w.Event("click"));
await router.push("/settings/two"); await router.push("/settings");
check("the layout's own <RouterView>, without keep-alive, rebuilds its pages", r.querySelector(".Inner1 button").textContent == "0" && log.filter(e => e == "Inner1:mounted").length == 2, log.join());
const layout = r.querySelector(".layout");
await router.push("/"); log = []; await router.push("/settings");
check("an unnamed route picked by path (/settings*) comes back as it was; it kept following the route while away, so its child is built again, and hears it's shown", r.querySelector(".layout") === layout && log.join() == "Dash:off,Layout:on,Inner1:mounted,Inner1:on", log.join());
check("router.is(): by name, by path with *, and either of several", !router.is("dash") && router.is("/settings*") && router.is("dash", "/settings") && !router.is("/settings/*"));
await router.push("/");
log = [];
keep.value = false;
check("binding keep-alive to false drops the pages kept (the layout, its child already gone with the route); the one showing isn't kept any more", log.join() == "Layout:unmounted", log.join());
log = [];
await router.push("/other");
check("…so leaving it unmounts it", log.join() == "Dash:unmounted,Other:mounted", log.join());

const bad = document.createElement("main"); bad.id = "bad"; document.body.append(bad);
createApp({ setup: () => ({ current: ref(A) }), template: `<KeepAlive max="0"><Component :is="current" /></KeepAlive>` }).mount("#bad");
check("a max that isn't a whole number above 0 warns, and keeps everything", /max="0"> takes a whole number above 0/.test(take()));
const odd = document.createElement("main"); odd.id = "odd"; document.body.append(odd);
createApp({ template: `<KeepAlive><div><Component is="p" /></div></KeepAlive>` }).mount("#odd");
check("<KeepAlive> around anything but a single <Component :is> warns, and renders it, keeping nothing", /keeps the components of a single <Component :is> directly inside it/.test(take()) && odd.querySelector("div > p") != null);
const fn = document.createElement("main"); fn.id = "fn"; document.body.append(fn);
const pick = ref(A);
log = [];
createApp({ setup: () => ({ pick, onlyB: component => component.name == "B" }), template: `<KeepAlive :include="onlyB"><Component :is="pick" /></KeepAlive>` }).mount("#fn");
pick.value = B; pick.value = A; log = []; pick.value = B;
check("include can be a test, given the component: B kept, A not", log.join() == "A:unmounted,B:on", log.join());
onActivated(() => {});
check("onActivated() outside setup() warns", /onActivated\(\) only works in a component's setup\(\)/.test(take()));
check("no other warnings or errors", !take(), take());
