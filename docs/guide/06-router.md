# The router

Mana's router maps URLs to pages. It uses the browser's history, so URLs are ordinary paths (`/invoices/42`),
and its routes read like Laravel's: `{id}` parameters, `where` constraints, names and middleware.

## Setting it up

Each page is a component. Here are three:

```html src/views/Home.mana
<template>
  <h1>Home</h1>
</template>
```

```html src/views/Invoices.mana
<script lang="ts">
import { defineComponent } from "@mana-js/mana";

export default defineComponent({
  setup() {
    return { invoices: [{ id: 41, number: "INV-041" }, { id: 42, number: "INV-042" }] };
  },
});
</script>

<template>
  <h1>Invoices</h1>
  <ul>
    <li m-for="invoice in invoices" :key="invoice.id">
      <RouterLink :to="{ name: 'invoices.show', params: { id: invoice.id } }">{{ invoice.number }}</RouterLink>
    </li>
  </ul>
</template>
```

```html src/views/Invoice.mana
<script lang="ts">
import { computed, defineComponent, useRoute } from "@mana-js/mana";

export default defineComponent({
  setup() {
    const route = useRoute();

    return { id: computed(() => Number(route.params.id)) };
  },
});
</script>

<template>
  <h1>Invoice {{ id }}</h1>
</template>
```

`createRouter()` takes the routes. Each has a `path` and a `component`, and can have a `name`:

```ts src/router.ts
import { createRouter } from "@mana-js/mana";

import Home from "./views/Home.mana";
import Invoice from "./views/Invoice.mana";
import Invoices from "./views/Invoices.mana";

export default createRouter({
  routes: [
    { path: "/", name: "home", component: Home },
    { path: "/invoices", name: "invoices", component: Invoices },
    { path: "/invoices/{id}", name: "invoices.show", component: Invoice, where: { id: "\\d+" } },
    { path: "*", component: Home },
  ],
});
```

The app shows the current page with `<RouterView>`, and links to pages with `<RouterLink>`:

```html src/App.mana
<template>
  <nav>
    <RouterLink to="/">Home</RouterLink>
    <RouterLink to="/invoices">Invoices</RouterLink>
  </nav>

  <main>
    <RouterView />
  </main>
</template>
```

`app.use(router)` installs it, and registers `RouterView` and `RouterLink` for every template:

```ts src/main.ts
import { createApp } from "@mana-js/mana";

import App from "./App.mana";
import router from "./router";

createApp(App)
  .use(router)
  .mount("#app");
```

<!-- test
assert.equal(text("main"), "Home");
await click("nav a:nth-of-type(2)");
assert.equal(location.pathname, "/invoices");
assert.equal(document.querySelector("nav a:nth-of-type(2)").className, "router-link-active router-link-exact-active");
await click("main li:nth-of-type(2) a");
assert.equal(location.pathname, "/invoices/42");
assert.equal(text("main"), "Invoice 42");
assert.equal(document.querySelector("nav a:nth-of-type(2)").className, "router-link-active");
history.back();
await settle();
assert.equal(text("main h1"), "Invoices");
-->

Routes are tried in the order they're written; `*` matches anything, so it goes last, for a "not found"
page. A trailing slash still matches.

A production server must answer every page's path with `index.html`, as Vite's development server does,
so a page that's reloaded or opened from a link still finds the app.

## Routes

- **Parameters** are whole segments in braces: `/invoices/{id}`. `{id?}` may be left out
  (`/reports/{year?}` matches `/reports` and `/reports/2026`); a missing one isn't in `params`.
- **`where`** constrains them with regular expressions, written as strings: `{ id: "\\d+" }`. A path that
  doesn't fit doesn't match, so the next route is tried. `{ path: ".*" }` lets the last parameter take
  slashes too.
- **`name`** lets code and links refer to a route without its path.
- **`meta`** holds anything you like about the route, for guards to read.
- **`children`** nests routes: see [Layouts](#layouts).

## The current route

`useRoute()` gives the current route, which is reactive: a template or `computed()` that reads it follows
navigation.

| | |
| --- | --- |
| `path` | `/invoices/42` |
| `params` | `{ id: "42" }`, always strings |
| `query` | `{ page: "2" }` for `?page=2` |
| `hash` | `#lines` |
| `fullPath` | The path, query and hash together |
| `name` | The route's name, or `null` |
| `meta` | The route's `meta`, merged with its parents' |

## Going somewhere

The router you created is the one to use. (In a component's `setup()`, `useRouter()` gives it too.)
`push()` goes to a path or a named route, adding to the browser's history; `replace()` takes the current
entry's place; `back()`, `forward()` and `go(n)` move through history:

```ts src/go.ts
import router from "./router";

await router.push("/invoices");
await router.push({ name: "invoices.show", params: { id: 42 }, query: { tab: "lines" } });

console.log(router.route.fullPath); // logs /invoices/42?tab=lines
console.log(router.url("invoices.show", { id: 7 })); // logs /invoices/7
```

<!-- test src/main.ts
await load("src/go.ts");
assert.deepEqual(logs, ["/invoices/42?tab=lines", "/invoices/7"]);
assert.equal(text("main h1"), "Invoice 42");
-->

`push()` and `replace()` return a promise of whether the app moved: a guard cancelling, or a newer
navigation starting first, both leave it where it was. `router.url()` builds a named route's path, as
Laravel's `route()` does; parameters the path doesn't have go in the query string.

`<RouterLink :to>` takes the same targets. It's a real `<a href>`, so opening it in a new tab works, and it
carries:

- `router-link-active` when the current path is where it leads or below it (a link to `/invoices` is
  active on `/invoices/42`; a link to `/` only on `/`);
- `router-link-exact-active` and `aria-current="page"` when it's exactly there.

`replace` on a link replaces the history entry instead. `router.is("invoices.*")` tells you whether the
current route matches, by name or (starting with `/`) by path.

## Guards and middleware

A **guard** runs before every navigation. It gets where the navigation is going and where it's coming
from, and returns what should happen:

- nothing, or `true`, to go ahead;
- `false` to cancel;
- a path or a named route, to go there instead.

It can return a promise of any of these. **Middleware** is a guard with a name, run only for the routes
that list it, as in Laravel. Here `auth` keeps signed-out visitors away from invoices:

```ts src/session.ts
import { ref } from "@mana-js/mana";

export const signedIn = ref(false);
```

```ts src/router.ts
import { createRouter } from "@mana-js/mana";

import { signedIn } from "./session";
import Home from "./views/Home.mana";
import Invoice from "./views/Invoice.mana";
import Invoices from "./views/Invoices.mana";

const router = createRouter({
  routes: [
    { path: "/", name: "home", component: Home },
    { path: "/invoices", name: "invoices", component: Invoices, middleware: "auth" },
    {
      path: "/invoices/{id}",
      name: "invoices.show",
      component: Invoice,
      middleware: ["auth", "role:accountant,owner"],
    },
  ],
});

router.middleware("auth", () => signedIn.value || { name: "home" });
router.middleware("role", (_to, _from, ...roles) => roles.includes("owner"));

router.beforeEach((to) => {
  document.title = to.name ?? "My app";
});

export default router;
```

<!-- test src/main.ts
await click("nav a:nth-of-type(2)");
assert.equal(location.pathname, "/");
assert.equal(text("main"), "Home");
(await load("src/session.ts")).signedIn.value = true;
await click("nav a:nth-of-type(2)");
assert.equal(location.pathname, "/invoices");
assert.equal(document.title, "invoices");
-->

`router.beforeEach()` adds a guard for every navigation, and `router.middleware(name, handler)` registers
middleware. A route lists its middleware by name, with parameters after a colon (`role:accountant,owner`),
which reach the handler after `to` and `from`. Guards run first, then the route's middleware, outermost
route first. Each returns a function that removes it again. Guards run in the app's context, so `inject()`
and stores work in them.

### Leaving a page

A page can ask before it's left, for unsaved changes, with `onBeforeRouteLeave()` in its `setup()`.
`onBeforeRouteUpdate()` runs when the page stays but its route changes (`/invoices/41` to `/invoices/42`):

```html src/views/Invoice.mana
<script lang="ts">
import { computed, defineComponent, onBeforeRouteLeave, ref, useRoute } from "@mana-js/mana";

export default defineComponent({
  setup() {
    const route = useRoute();
    const note = ref("");

    onBeforeRouteLeave(() => note.value == "" || window.confirm("Leave without saving your note?"));

    return {
      id: computed(() => Number(route.params.id)),
      note,
    };
  },
});
</script>

<template>
  <h1>Invoice {{ id }}</h1>
  <textarea m-model="note"></textarea>
</template>
```

<!-- test src/main.ts
(await load("src/session.ts")).signedIn.value = true;
await click("nav a:nth-of-type(2)");
await click("main li:nth-of-type(1) a");
await input("textarea", "Call Ama");
window.confirm = () => false;
await click("nav a:nth-of-type(1)");
assert.equal(location.pathname, "/invoices/41");
window.confirm = () => true;
await click("nav a:nth-of-type(1)");
assert.equal(location.pathname, "/");
-->

Refusing on the back button puts the URL back. Reloading or closing the tab is the browser's
`beforeunload` event, which the router doesn't see; add a listener for that yourself while there are
changes.

## Layouts

A route's `children` are pages inside it. Their paths continue the parent's (`billing` is
`/settings/billing`, and `""` is the parent's own path; one starting with `/` stands on its own), and the
parent shows them with a `<RouterView>` of its own, so a layout stays on screen, with its
state, while the pages inside it change:

```html src/views/SettingsLayout.mana
<template>
  <h1>Settings</h1>
  <RouterLink to="/settings">Profile</RouterLink>
  <RouterLink to="/settings/billing">Billing</RouterLink>
  <section>
    <RouterView />
  </section>
</template>
```

```html src/views/Profile.mana
<template>
  <p>Your profile</p>
</template>
```

```html src/views/Billing.mana
<template>
  <p>Your plan</p>
</template>
```

```ts src/router.ts
import { createRouter } from "@mana-js/mana";

import Home from "./views/Home.mana";
import Profile from "./views/Profile.mana";
import SettingsLayout from "./views/SettingsLayout.mana";

export default createRouter({
  routes: [
    { path: "/", name: "home", component: Home },
    {
      path: "/settings",
      component: SettingsLayout,
      meta: { section: "settings" },
      children: [
        { path: "", name: "settings.profile", component: Profile },
        { path: "billing", name: "settings.billing", component: () => import("./views/Billing.mana") },
      ],
    },
  ],
});
```

<!-- test src/main.ts
const router = (await load("src/router.ts")).default;
await router.push("/settings");
assert.equal(text("main"), "Settings Profile Billing Your profile");
await click("main a:nth-of-type(2)");
assert.equal(text("section"), "Your plan");
assert.equal(router.route.name, "settings.billing");
assert.equal(router.route.meta.section, "settings");
-->

The child's `meta` is merged over its parents'.

## Loading pages when they're needed

A route's `component` can be a function that imports it, as `settings.billing` above is. The page's code
is then split into a file of its own, which is downloaded the first time the route is visited, after its
guards have let the navigation through. The current page stays until the new one has arrived; the loaded
component is kept for next time.

If loading fails, the navigation is cancelled, and the error goes to `router.onError((error, to) => …)`
(or is logged, if there's no handler). `router.isReady()` resolves once the first page is showing.

## Keeping pages alive

`<RouterView keep-alive>` keeps pages it leaves, with their state, and shows them again as they were. Here
the home page keeps a draft:

```html src/views/Home.mana
<script lang="ts">
import { defineComponent, ref } from "@mana-js/mana";

export default defineComponent({
  setup() {
    return { draft: ref("") };
  },
});
</script>

<template>
  <h1>Home</h1>
  <input m-model="draft" placeholder="A note to self">
</template>
```

```html src/App.mana
<template>
  <nav>
    <RouterLink to="/">Home</RouterLink>
    <RouterLink to="/settings">Settings</RouterLink>
  </nav>

  <main>
    <RouterView keep-alive="home, /settings/*" />
  </main>
</template>
```

<!-- test src/main.ts
await input("main input", "Pay rent");
await click("nav a:nth-of-type(2)");
assert.equal(text("section"), "Your profile");
await click("nav a:nth-of-type(1)");
assert.equal(document.querySelector("main input").value, "Pay rent");
-->

The list picks pages by route name or, starting with `/`, by path, with `*` as a wildcard, as Laravel's
`routeIs()` does: `/settings/*` keeps the pages under `/settings`, but not `/settings` itself. A bare
`keep-alive` keeps every page; `:max="5"` limits how many. A kept page keeps running while it's away (its
resources still reload), and `onActivated()` and `onDeactivated()` tell it when it comes and goes.
