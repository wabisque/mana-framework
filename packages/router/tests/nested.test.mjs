import { check } from "@mana-js/testing/check";
import { useDom } from "@mana-js/testing/dom";

const w = useDom('<main id="app"></main>', { url: "http://ledger.test/" });

const warnings = [], errors = []; console.warn = m => warnings.push(m); console.error = (m, e) => errors.push(`${m} ${e?.message ?? ""}`);
const { createApp } = await import("@mana-js/runtime"); const { createRouter, useRoute } = await import("@mana-js/router"); const { ref } = await import("@mana-js/reactivity");

let layouts = 0;
const Layout = { setup() { layouts++; return { opened: ref(0) }; }, template: `<div class="layout"><nav><RouterLink to="/">Dashboard</RouterLink><RouterLink to="/accounts">Accounts</RouterLink></nav><button class="open" @click="opened = opened + 1">{{ opened }}</button><RouterView class="page" /></div>` };
const Home = { template: `<p>home</p>` };
const Accounts = { template: `<p>accounts</p>` };
const Account = { setup() { return { route: useRoute() }; }, template: `<p>account {{ route.params.id }} {{ route.meta.title }}</p>` };
const NotFound = { template: `<p>not found here</p>` };
const Login = { template: `<p class="login">login</p>` };
const router = createRouter({ routes: [
  { path: "/login", component: Login },
  { path: "/", component: Layout, meta: { signedIn: true, title: "Ledger" }, children: [
    { path: "", component: Home },
    { path: "accounts", component: Accounts },
    { path: "accounts/{id}", component: Account, meta: { title: "Account" } },
    { path: "secret", component: Home, meta: { locked: true } },
    { path: "*", component: NotFound },
  ] },
] });
router.beforeEach(to => to.meta.locked ? "/login" : undefined);
createApp({ template: `<RouterView />` }).use(router).mount("#app");
await router.isReady();
const root = document.getElementById("app");
const page = () => root.querySelector(".layout .page")?.textContent;
const links = () => [...root.querySelectorAll("nav a")];
const state = a => `${a.textContent.trim()}:${a.classList.contains("router-link-active") ? "active" : ""}${a.classList.contains("router-link-exact-active") ? "+exact" : ""}`;
check("/ shows the layout with the child in its nested <RouterView>, which takes the class", page() == "home" && root.querySelector(".layout > p.page") != null, root.innerHTML.slice(0, 200));
check("the route's chain is outermost first", router.route.chain.length == 2 && router.route.chain[0].component == Layout && router.route.matched?.component == Home);
check("on /, only the root link is active (and exact)", links().map(state).join() == "Dashboard:active+exact,Accounts:", links().map(state).join());
root.querySelector(".open").dispatchEvent(new w.Event("click"));
links()[1].dispatchEvent(new w.MouseEvent("click", { bubbles: true, cancelable: true })); await new Promise(r => setTimeout(r, 10));
check("a link in the layout swaps only the child; the layout and its state stay", page() == "accounts" && layouts == 1 && root.querySelector(".open").textContent == "1");
await router.push("/accounts/42");
check("params reach the child; meta merges, the child's winning", page() == "account 42 Account" && router.route.meta.signedIn === true && router.route.meta.title == "Account", `${page()} ${JSON.stringify(router.route.meta)}`);
check("Accounts stays active below it (not exact); the root doesn't", links().map(state).join() == "Dashboard:,Accounts:active", links().map(state).join());
await router.push("/nope/deeper");
check("a nested '*' catches the rest inside the layout", page() == "not found here");
await router.push("/secret");
check("a guard sees the child's meta and redirects", w.location.pathname == "/login" && root.querySelector(".login") && !root.querySelector(".layout"));
await router.push("/accounts/");
check("leaving and coming back builds the layout again; a trailing slash still matches", layouts == 2 && page() == "accounts");
check("no warnings or errors", !warnings.length && !errors.length, [...warnings, ...errors].join(" | "));
