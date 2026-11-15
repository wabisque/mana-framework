import { check } from "@mana-js/testing/check";
import { useDom } from "@mana-js/testing/dom";

const w = useDom('<main id="app"></main>', { url: "http://ledger.test/login" });

const warnings = [], errors = []; console.warn = m => warnings.push(m); console.error = (m, e) => errors.push(`${m}${e?.message ? " " + e.message : ""}`);
const { createApp } = await import("@mana-js/runtime"); const { createRouter, useRoute, useRouter } = await import("@mana-js/router");

const take = () => [...warnings.splice(0), ...errors.splice(0)].join(" | ");
const thrown = fn => { try { fn(); return ""; } catch(e) { return e.message; } };
const tick = () => new Promise(r => setTimeout(r, 10));
const C = name => ({ setup() { return { route: useRoute() }; }, template: `<p class="${name}">${name} {{ route.params.id }}{{ route.params.year }}{{ route.params.path }}</p>` });

// Path syntax
check("':id' throws, pointing at {id}", /writes a param as ":id".*"\{id\}"/.test(thrown(() => createRouter({ routes: [{ path: "/a/:id", component: C("a") }] }))));
check("a param inside a segment throws", /a param is a whole segment/.test(thrown(() => createRouter({ routes: [{ path: "/a/x{id}", component: C("a") }] }))));
check("a param named twice throws", /has \{id\} twice/.test(thrown(() => createRouter({ routes: [{ path: "/a/{id}/b/{id}", component: C("a") }] }))));
check("a constraint that isn't a regex throws", /isn't a regular expression/.test(thrown(() => createRouter({ routes: [{ path: "/a/{id}", where: { id: "(" }, component: C("a") }] }))));
createRouter({ routes: [{ path: "/a/{id}", where: { ib: "\\d+" }, component: C("a") }] });
check("a constraint on a param no route has warns", /constrains \{ib\}/.test(take()));

const Accounts = C("accounts"), NewAccount = C("new-account"), Account = C("account"), Reports = C("reports"), Files = C("files"), Login = C("login"), Admin = C("admin"), Layout = { template: `<div class="layout"><RouterLink :to="{ name: 'accounts.show', params: { id: 7 } }">Seven</RouterLink><RouterLink :to="{ name: 'accounts.index' }">All</RouterLink><RouterView /></div>` };
const order = [];
const routes = [
  { path: "/login", name: "login", component: Login },
  { path: "/", component: Layout, middleware: "auth", where: { id: "\\d+" }, children: [
    { path: "accounts", name: "accounts.index", component: Accounts },
    { path: "accounts/new", name: "accounts.create", component: NewAccount },
    { path: "accounts/{id}", name: "accounts.show", component: Account },
    { path: "reports/{year?}", name: "reports", where: { year: "\\d{4}" }, component: Reports },
    { path: "files/{path}", name: "files", where: { path: ".*" }, component: Files },
    { path: "admin", name: "admin", middleware: ["auth", "role:admin,owner"], component: Admin },
    { path: "ghost", name: "ghost", middleware: "nobody", component: Admin },
    { path: "dup", name: "login", component: Admin },
  ] },
];
const router = createRouter({ routes });
check("a second route with a taken name warns", /Two routes are named "login"/.test(take()));

// Matching
const at = path => { const r = router.resolve(path); return `${r.matched ? r.name : "none"} ${JSON.stringify(r.params)}`; };
check("{id} with where \\d+ matches digits", at("/accounts/42") == `accounts.show {"id":"42"}`, at("/accounts/42"));
check("…and the parent's where keeps /accounts/abc from matching", at("/accounts/abc") == "none {}", at("/accounts/abc"));
check("/accounts/new goes to its own route", at("/accounts/new") == "accounts.create {}");
check("{year?} matches with the segment", at("/reports/2026") == `reports {"year":"2026"}`);
check("…and without it (the param is missing, not empty)", at("/reports") == "reports {}" && at("/reports/") == "reports {}", at("/reports"));
check("…but not with one that breaks its constraint", at("/reports/26") == "none {}");
check("where '.*' lets a param take slashes", at("/files/a/b%20c.txt") == `files {"path":"a/b c.txt"}`, at("/files/a/b%20c.txt"));

// url()
check("url: fills params", router.url("accounts.show", { id: 42 }) == "/accounts/42");
check("url: a missing required param throws", /needs \{id\}/.test(thrown(() => router.url("accounts.show"))));
check("url: a param that breaks its constraint throws", /"abc" doesn't fit \{id\}'s constraint/.test(thrown(() => router.url("accounts.show", { id: "abc" }))));
check("url: a missing optional param drops its segment", router.url("reports") == "/reports" && router.url("reports", { year: 2026 }) == "/reports/2026");
check("url: other params go in the query string (as in Laravel)", router.url("accounts.index", { page: 2, sort: "name" }) == "/accounts?page=2&sort=name", router.url("accounts.index", { page: 2, sort: "name" }));
check("url: values are encoded; a '.*' param keeps its slashes", router.url("files", { path: "a/b c.txt" }) == "/files/a/b%20c.txt", router.url("files", { path: "a/b c.txt" }));
check("url: an unknown name throws", /No route is named "nope"/.test(thrown(() => router.url("nope"))));
check("resolve: a named target with query and hash", router.resolve({ name: "accounts.show", params: { id: 3 }, query: { tab: "ledger" }, hash: "#top" }).fullPath == "/accounts/3?tab=ledger#top");

// Middleware
let user = null;
router.beforeEach(() => { order.push("beforeEach"); });
router.middleware("auth", to => { order.push("auth"); if(!user) return { name: "login", query: { redirect: to.fullPath } }; });
router.middleware("role", (to, from, ...roles) => { order.push(`role:${roles.join("+")}`); return roles.includes(user?.role); });
createApp({ template: `<RouterView />` }).use(router).mount("#app");
await router.isReady();
const root = document.getElementById("app");
check("a route without middleware only meets beforeEach", order.join() == "beforeEach" && root.querySelector(".login") != null, order.join());
order.length = 0;
check("push by name (redirected, it still moved)", await router.push({ name: "accounts.show", params: { id: 5 } }) === true && w.location.pathname == "/login" && w.location.search == "?redirect=%2Faccounts%2F5", w.location.href);
check("…the parent's middleware ran for the child, after beforeEach, and redirected", order.join() == "beforeEach,auth,beforeEach", order.join());
check("route.name follows", router.route.name == "login");
user = { role: "clerk" }; order.length = 0;
await router.push({ name: "admin" });
check("a route lists the parent's middleware again: it runs once; parameters follow the name", order.join() == "beforeEach,auth,role:admin+owner", order.join());
check("…and false cancels", w.location.pathname == "/login");
user = { role: "owner" };
await router.push("/admin");
check("…which lets the owner in", w.location.pathname == "/admin" && root.querySelector(".admin") != null);
await router.push({ name: "ghost" });
check("unregistered middleware cancels, saying so", w.location.pathname == "/admin" && /lists the middleware "nobody", which isn't registered/.test(take()));

// <RouterLink :to>
await router.push("/accounts/7");
const links = [...root.querySelectorAll(".layout a")];
check("<RouterLink :to='{ name, params }'> builds its href", links.map(a => a.getAttribute("href")).join() == "/accounts/7,/accounts", links.map(a => a.outerHTML).join());
check("…and is active by it", links[0].classList.contains("router-link-exact-active") && links[1].classList.contains("router-link-active") && !links[1].classList.contains("router-link-exact-active"));
links[1].dispatchEvent(new w.MouseEvent("click", { bubbles: true, cancelable: true })); await tick();
check("…and navigates to it", w.location.pathname == "/accounts" && root.querySelector(".accounts") != null);

check("no other warnings or errors", !warnings.length && !errors.length, take());
