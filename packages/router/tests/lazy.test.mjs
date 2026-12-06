import { check } from "@mana-js/testing/check";
import { useDom } from "@mana-js/testing/dom";

const w = useDom('<main id="app"></main>', { url: "http://ledger.test/reports" });

const warnings = [], errors = []; console.warn = m => warnings.push(m); console.error = (m, e) => errors.push(`${m}${e?.message ? " " + e.message : ""}`);
const { createApp } = await import("@mana-js/runtime"); const { createRouter } = await import("@mana-js/router");

const take = () => [...warnings.splice(0), ...errors.splice(0)].join(" | ");
const wait = ms => new Promise(r => setTimeout(r, ms));
const later = (value, ms = 30) => new Promise(r => setTimeout(() => r(value), ms));

const calls = {};
const count = name => { calls[name] = (calls[name] ?? 0) + 1; };
const Page = name => ({ template: `<p class="page">${name}</p>` });
const Home = Page("home");
let failNext = true;
const router = createRouter({ routes: [
  { path: "/", component: Home },
  { path: "/reports", component: () => { count("reports"); return later({ default: Page("reports") }); } },
  { path: "/accounts", component: () => { count("accounts"); return later(Page("accounts"), 60); } },
  { path: "/secret", name: "secret", middleware: "deny", component: () => { count("secret"); return later({ default: Page("secret") }); } },
  { path: "/old", component: () => { count("old"); return later({ default: Page("old") }); } },
  { path: "/flaky", component: () => { count("flaky"); return failNext ? Promise.reject(new Error("chunk failed")) : later({ default: Page("flaky") }); } },
  { path: "/settings", component: () => later({ default: { template: `<div class="layout"><RouterView /></div>` } }), children: [
    { path: "", component: () => { count("general"); return later({ default: Page("general") }, 50); } },
  ] },
] });
router.middleware("deny", () => false);
router.beforeEach(to => to.path == "/old" ? "/" : undefined);

check("resolve(): a lazy route not loaded yet has no component; a plain one has its own", router.resolve("/accounts").components[0] === null && router.resolve("/").components[0] === Home);
createApp({ template: `<RouterView />` }).use(router).mount("#app");
const root = document.getElementById("app");
const page = () => root.querySelector(".page")?.textContent;
check("opened at a lazy route: nothing shows until it's loaded", !root.querySelector(".page") && router.route.path == "");
await router.isReady();
check("…isReady() waits for it; then it shows (a module's default export)", page() == "reports" && calls.reports == 1);

await router.push("/");
const going = router.push("/accounts"); await wait(20);
check("while a lazy page loads, the current page and URL stay", page() == "home" && router.route.path == "/" && w.location.pathname == "/");
check("…and the navigation resolves to true once it's there (a component given directly)", await going === true && page() == "accounts" && w.location.pathname == "/accounts");
await router.push("/"); await router.push("/accounts");
check("a second visit doesn't load it again, and doesn't wait", calls.accounts == 1 && page() == "accounts");
check("resolve() has it now", router.resolve("/accounts").components[0] != null);

await router.push({ name: "secret" });
check("middleware that cancels: nothing downloaded", calls.secret === undefined && page() == "accounts");
await router.push("/old");
check("a guard that redirects: the redirected-from page isn't downloaded", calls.old === undefined && page() == "home");

let heard = null;
check("a failed load: push resolves false, the page stays, the failure is logged without handlers", await router.push("/flaky") === false && page() == "home" && w.location.pathname == "/" && /Navigation to "\/flaky" failed; it's cancelled\. chunk failed/.test(take()));
const stop = router.onError((error, to) => { heard = `${error.message} → ${to.path}`; });
await router.push("/flaky");
check("…onError() hears it instead, with where it was going", heard == "chunk failed → /flaky" && !take());
failNext = false;
check("…and it's tried again next time", await router.push("/flaky") === true && page() == "flaky" && calls.flaky == 3);
stop();

await router.push("/");
const slow = router.push("/settings"); await wait(5);
const fast = router.push("/reports");
check("a newer navigation wins over a lazy one still loading", await fast === true && await slow === false && page() == "reports");
await wait(80);
check("…and the older one's arrival changes nothing", page() == "reports" && w.location.pathname == "/reports");
await router.push("/settings");
check("a lazy layout and its lazy child nest, reusing what the overtaken navigation loaded", root.querySelector(".layout > .page")?.textContent == "general" && calls.general == 1, root.innerHTML);
check("no other warnings or errors", !take());
