import type { ApplicationPlugin } from "#!";
import type Application from "#/Application";
import { compileRoute, matchRoute, ROUTER } from "#internal/router";
import { Signal } from "#reactivity";
import type {
  CompiledRoute,
  NavigationGuard,
  NavigationResult,
  RouteLocation,
  RouterOptions,
  RouteTarget,
} from "#router";
import RouterLink from "#router/RouterLink";
import RouterView from "#router/RouterView";

// How a navigation reaches the browser's history: a new entry, in place of the current one, or already
// there (the back and forward buttons moved the URL before the router heard about it).
type NavigationMode = "pop" | "push" | "replace";

// How many redirects one navigation may follow before it's treated as a loop and cancelled.
const REDIRECT_LIMIT = 10;

// Where the app is before its first navigation: nowhere, so <router-view> shows nothing yet.
const START: RouteLocation = Object.freeze({
  fullPath: "",
  hash: "",
  matched: null,
  meta: {},
  params: {},
  path: "",
  query: {},
});

// Moves between the app's pages without reloading (C5), through the History API: each page has a real
// path (`/register`), and the browser's back and forward buttons work. The current location is a signal,
// so whatever reads it (the template through <router-view>, effects) follows navigation.
// Every navigation goes through the guards first (beforeEach()), the first one included, which install()
// starts from the URL the page was opened at. A navigation is asynchronous, since a guard may wait.
// It's an app plugin: app.use(router) provides it to every component (useRouter(), useRoute()) and
// registers <router-view> and <router-link>.
export default class Router implements ApplicationPlugin {
  // The current location, read-only: every read goes to the signal, so it's tracked, and writes warn.
  readonly route: Readonly<RouteLocation>;

  private app: Application | null;
  private readonly current: Signal<RouteLocation>;
  private readonly guards: NavigationGuard[];
  private latest;
  private readonly ready: Promise<void>;
  private readonly routes: readonly CompiledRoute[];
  private readonly settle: () => void;

  constructor(options: RouterOptions) {
    this.app = null;
    this.current = new Signal(START);
    this.guards = [];
    this.latest = 0;
    this.routes = options.routes.map(compileRoute);

    {
      const { promise, resolve } = Promise.withResolvers<void>();

      this.settle = resolve;
      this.ready = promise;
    }

    {
      const current = this.current;

      this.route = new Proxy({ ...START }, {
        get: (_, key) => Reflect.get(current.value, key),
        set: (_, key) => {
          console.warn(`[mana] The route is read-only; navigate with router.push() instead of setting "${String(key)}".`);

          return true;
        },
      });
    }
  }

  back() {
    window.history.back();
  }

  // Adds a guard, run after those added before it. The function it returns removes it again.
  beforeEach(guard: NavigationGuard) {
    this.guards.push(guard);

    return () => {
      const index = this.guards.indexOf(guard);

      if(index != -1)
        this.guards.splice(index, 1);
    };
  }

  forward() {
    window.history.forward();
  }

  go(delta: number) {
    window.history.go(delta);
  }

  // Provides the router to the app and registers its components. The first app to install it also follows
  // the browser's back and forward buttons (popstate), and makes the first navigation, to where the page
  // was opened, through the guards.
  install(app: Application) {
    app.provide(ROUTER, this);
    app.component("RouterLink", RouterLink);
    app.component("RouterView", RouterView);

    if(this.app)
      return;

    this.app = app;

    window.addEventListener("popstate", () => void this.navigate(window.location.href, "pop"));

    void this.navigate(window.location.href, "replace")
      .finally(this.settle);
  }

  // Resolves once the first navigation has finished, wherever the guards sent it.
  isReady() {
    return this.ready;
  }

  // Goes to `target`, adding an entry to the browser's history. Resolves to whether it moved: going where
  // the app already is, a guard cancelling, or a newer navigation starting first, all leave it in place.
  push(target: RouteTarget) {
    return this.navigate(target, "push");
  }

  // Goes to `target` in place of the current history entry.
  replace(target: RouteTarget) {
    return this.navigate(target, "replace");
  }

  // Where `target` leads, without going there: its URL (relative to the current one, as a link's href is)
  // and the route it matches. <router-link> uses it for its href.
  resolve(target: RouteTarget): RouteLocation {
    const url = new URL(typeof target == "string" ? target : target.path, window.location.href);

    if(typeof target != "string") {
      for(const [key, value] of Object.entries(target.query ?? {}))
        url.searchParams.set(key, value);

      url.hash = target.hash ?? "";
    }

    const match = matchRoute(this.routes, url.pathname);

    return {
      fullPath: url.pathname + url.search + url.hash,
      hash: url.hash,
      matched: match?.record ?? null,
      meta: match?.record.meta ?? {},
      params: match?.params ?? {},
      path: url.pathname,
      query: Object.fromEntries(url.searchParams),
    };
  }

  // Asks the guards, in order, and follows their redirects. Each navigation is numbered: one that's
  // overtaken by a newer one while a guard waits gives up. Only then does the URL change (for "pop",
  // it already has: a cancelled one puts the URL back, a redirected one replaces it) and the route with it.
  private async navigate(target: RouteTarget, mode: NavigationMode, redirects = 0): Promise<boolean> {
    const id = ++this.latest;
    const from = this.current.peek();
    const to = this.resolve(target);

    if(to.fullPath == from.fullPath)
      return false;

    for(const guard of [...this.guards]) {
      const result = await this.ask(guard, to, from);

      if(id != this.latest)
        return false;

      if(result === false) {
        if(mode == "pop")
          window.history.replaceState(null, "", from.fullPath);

        return false;
      }

      if(result === true || result === undefined)
        continue;

      if(redirects >= REDIRECT_LIMIT) {
        console.warn(`[mana] Navigation to "${to.fullPath}" was redirected ${REDIRECT_LIMIT} times; cancelling it.`);

        return false;
      }

      return this.navigate(result, mode == "push" ? "push" : "replace", redirects + 1);
    }

    if(!to.matched)
      console.warn(`[mana] No route matches "${to.path}".`);

    if(mode == "push")
      window.history.pushState(null, "", to.fullPath);
    else if(mode == "replace" || window.location.pathname + window.location.search + window.location.hash != to.fullPath)
      window.history.replaceState(null, "", to.fullPath);

    this.current.value = to;

    return true;
  }

  // One guard's answer, in the app's context. A guard that throws cancels the navigation.
  private async ask(guard: NavigationGuard, to: RouteLocation, from: RouteLocation): Promise<NavigationResult> {
    try {
      return await (this.app ? this.app.runWithContext(() => guard(to, from)) : guard(to, from));
    } catch(error) {
      console.error("[mana] A navigation guard threw; the navigation is cancelled.", error);

      return false;
    }
  }
}
