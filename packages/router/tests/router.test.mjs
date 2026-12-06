import { check } from "@mana-js/testing/check";
import { useDom } from "@mana-js/testing/dom";

const w = useDom('<main id="app"></main>', { url: "http://ledger.test/login" });

const warnings = []; console.warn = m => warnings.push(m);
const { createApp, defineComponent } = await import("@mana-js/runtime"); const { createRouter, useRoute, useRouter } = await import("@mana-js/router"); const { effect } = await import("@mana-js/reactivity");

const take = () => warnings.splice(0).join(" | ");
const tick = () => new Promise(r => setTimeout(r, 20));
// The back button is jsdom's popstate, on a timer, and then a navigation: wait for what it should lead to
// (for a second at most), so a busy machine doesn't fail the check.
const until = async (condition) => { for(const end = Date.now() + 1000; !condition() && Date.now() < end;) await tick(); };

let signInMade = 0, signInEffects = 0;
const SignIn = { setup() { signInMade++; const route = useRoute(); effect(() => { route.path; signInEffects++; }); return {}; }, template: `<div class="sign-in">Sign in <router-link to="/register" class="link">Create account</router-link><router-link to="/login">Here</router-link></div>` };
const Register = { template: `<div class="register">Register</div>` };
const Account = defineComponent({ setup() { const route = useRoute(); return { route }; }, template: `<p class="account">Account {{ route.params.id }} {{ route.query.tab }}</p>` });
const NotFound = { template: `<p class="nf">Not found</p>` };
const router = createRouter({ routes: [
  { path: "/login", component: SignIn },
  { path: "/register", component: Register },
  { path: "/accounts/{id}", component: Account },
  { path: "*", component: NotFound },
] });

// resolve
let r = router.resolve("/accounts/a%20b?tab=ledger#top");
check("resolve: params decoded, query and hash", r.params.id == "a b" && r.query.tab == "ledger" && r.hash == "#top" && r.fullPath == "/accounts/a%20b?tab=ledger#top" && r.matched?.component == Account, JSON.stringify({ ...r, matched: !!r.matched }));
check("resolve: a trailing slash still matches", router.resolve("/register/").matched?.component == Register);
check("resolve: relative to the current URL", router.resolve("register").path == "/register");
check("resolve: parts", router.resolve({ path: "/accounts/7", query: { tab: "x" }, hash: "#h" }).fullPath == "/accounts/7?tab=x#h");
check("resolve: '*' catches the rest", router.resolve("/nope/deeper").matched?.component == NotFound);

const App = { template: `<header>Ledger</header><router-view class="page"></router-view>` };
const app = createApp(App).use(router);
app.mount("#app");
await router.isReady();
const root = document.getElementById("app");
const page = () => root.querySelector(".page");
check("the current route's component renders, with <router-view>'s class", page()?.classList.contains("sign-in") && signInMade == 1, root.innerHTML);
const [toRegister, toLogin] = root.querySelectorAll("a");
check("links are real hrefs, with the fallthrough class", toRegister.getAttribute("href") == "/register" && toRegister.classList.contains("link"), toRegister.outerHTML);
check("the link to where we are is active, exact, aria-current", toLogin.classList.contains("router-link-active") && toLogin.classList.contains("router-link-exact-active") && toLogin.getAttribute("aria-current") == "page" && !toRegister.classList.contains("router-link-active"), toLogin.outerHTML);

const modified = new w.MouseEvent("click", { bubbles: true, cancelable: true, ctrlKey: true });
toRegister.dispatchEvent(modified);
check("a ctrl-click is left to the browser", !modified.defaultPrevented && w.location.pathname == "/login");

const lengthBefore = w.history.length;
const click = new w.MouseEvent("click", { bubbles: true, cancelable: true, button: 0 });
toRegister.dispatchEvent(click);
await tick();
check("a click navigates: default prevented, URL pushed", click.defaultPrevented && w.location.pathname == "/register" && w.history.length == lengthBefore + 1);
check("the view swaps in place, keeping <router-view>'s class", page()?.classList.contains("register") && root.querySelector(".sign-in") == null && root.firstElementChild?.tagName == "HEADER", root.innerHTML);
const effectsAfter = signInEffects;
await router.push("/accounts/1?tab=ledger");
check("the old page's effects stopped", signInEffects == effectsAfter);
check("params and query reach the page", page()?.textContent == "Account 1 ledger", page()?.textContent);
const accountEl = page();
await router.push("/accounts/2");
check("same component, new params: kept, and it follows", page() === accountEl && page()?.textContent.trim() == "Account 2", page()?.textContent);
check("pushing where we are does nothing", (await router.push("/accounts/2")) === false);
const len = w.history.length;
await router.replace("/register");
check("replace swaps without a new history entry", w.history.length == len && w.location.pathname == "/register" && page()?.classList.contains("register"));

router.back();
await until(() => w.location.pathname == "/accounts/1" && page()?.textContent == "Account 1 ledger");
check("back (popstate) follows the browser", w.location.pathname == "/accounts/1" && page()?.textContent == "Account 1 ledger", `${w.location.pathname} ${page()?.textContent}`);

await router.push("/nowhere");
check("unmatched paths fall to '*'", page()?.classList.contains("nf"));
const bare = createRouter({ routes: [{ path: "/a", component: Register }] });
await bare.push("/b");
check("no route at all warns", take().includes('No route matches "/b"'));

router.route.path = "/x";
check("the route is read-only", take().includes("read-only") && router.route.path == "/nowhere");
let threw = null; try { useRouter(); } catch(e) { threw = e.message; }
check("useRouter() without a router throws", threw?.includes("needs a router"), threw);
take();
await router.push("/login");
const links = root.querySelectorAll("a");
check("back on a page with links, the right one is active", links[1]?.classList.contains("router-link-exact-active") && signInMade == 2);
check("no warnings", warnings.length == 0, take());

// --- guards (step 3)
const { injectionKey } = await import("@mana-js/runtime");
const SESSION = injectionKey("session");
const session = { user: null };
const errs = []; console.error = (m) => errs.push(m);
const Secret = { template: `<p class="secret">secret</p>` }, Login = { template: `<p class="login">login</p>` }, Slow = { template: `<p class="slow">slow</p>` };
w.history.replaceState(null, "", "/secret?x=1");
const guarded = createRouter({ routes: [
  { path: "/secret", component: Secret, meta: { signedIn: true } },
  { path: "/login", component: Login, meta: { signedOut: true } },
  { path: "/slow", component: Slow },
  { path: "/loop", component: Slow },
  { path: "/boom", component: Slow },
] });
const seenFrom = [];
guarded.beforeEach((to, from) => {
  seenFrom.push(from.fullPath);
  const { user } = inject(SESSION);
  if(to.meta.signedIn && !user) return { path: "/login", query: { redirect: to.fullPath } };
  if(to.meta.signedOut && user) return "/secret";
});
const { inject } = await import("@mana-js/runtime");
document.body.insertAdjacentHTML("beforeend", '<main id="g"></main>');
const gapp = createApp({ template: `<router-view></router-view>` }).provide(SESSION, session).use(guarded);
gapp.mount("#g");
const g = document.getElementById("g");
check("before the first navigation, the view is empty", g.textContent == "");
await guarded.isReady();
check("the first navigation is guarded (its guard injecting the app-wide session): opened at a signed-in page, it lands on /login with the way back", w.location.pathname + w.location.search == "/login?redirect=%2Fsecret%3Fx%3D1" && g.textContent == "login" && seenFrom[0] == "", `${w.location.href} ${g.textContent}`);
session.user = { email: "a@b.c" };
check("a signed-in user is sent away from /login", (await guarded.push("/login")) === true && w.location.pathname == "/secret" && g.textContent == "secret", `${w.location.pathname} ${g.textContent}`);
const stop = guarded.beforeEach(to => to.path == "/slow" ? new Promise(r => setTimeout(() => r(true), 30)) : undefined);
const slow = guarded.push("/slow");
check("an async guard holds the navigation", g.textContent == "secret");
check("…and lets it through once it settles", (await slow) === true && g.textContent == "slow");
await guarded.push("/secret");
const overtaken = guarded.push("/slow");
const newer = guarded.push("/loop");
check("a newer navigation overtakes one still waiting", (await overtaken) === false && (await newer) === true && w.location.pathname == "/loop" && g.textContent == "slow", `${w.location.pathname}`);
await guarded.push("/secret");
stop();
const blocker = guarded.beforeEach(to => to.path == "/slow" ? false : undefined);
check("false cancels", (await guarded.push("/slow")) === false && g.textContent == "secret");
blocker();
check("a removed guard no longer runs", (await guarded.push("/slow")) === true);
const looper = guarded.beforeEach(to => to.path == "/loop" ? "/loop?" + Math.random() : undefined);
check("an endless redirect is cancelled with a warning", (await guarded.push("/loop")) === false && take().includes("redirected 10 times"));
looper();
const thrower = guarded.beforeEach(to => { if(to.path == "/boom") throw new Error("x"); });
check("a guard that throws cancels, with an error", (await guarded.push("/boom")) === false && errs.some(m => String(m).includes("guard threw")));
thrower();
await guarded.push("/secret");
let popAsked = false;
const popBlock = guarded.beforeEach((to, from) => from.path == "/secret" && to.path == "/slow" ? (popAsked = true, false) : undefined);
guarded.back();
await until(() => popAsked);
await tick();
check("back, cancelled by a guard, puts the URL back", w.location.pathname == "/secret" && g.textContent == "secret", `${w.location.pathname} ${g.textContent}`);
popBlock();
