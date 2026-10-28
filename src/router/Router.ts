import type { ApplicationPlugin } from "#!";
import type Application from "#/Application";
import { compileRoute, matchRoute, ROUTER } from "#internal/router";
import { Signal } from "#reactivity";
import type {
  CompiledRoute,
  RouteLocation,
  RouterOptions,
  RouteTarget,
} from "#router";
import RouterLink from "#router/RouterLink";
import RouterView from "#router/RouterView";

// Moves between the app's pages without reloading (C5), through the History API: each page has a real
// path (`/register`), and the browser's back and forward buttons work. The current location is a signal,
// so whatever reads it (the template through <router-view>, effects) follows navigation.
// It's an app plugin: app.use(router) provides it to every component (useRouter(), useRoute()) and
// registers <router-view> and <router-link>.
export default class Router implements ApplicationPlugin {
  // The current location, read-only: every read goes to the signal, so it's tracked, and writes warn.
  readonly route: Readonly<RouteLocation>;

  private readonly current: Signal<RouteLocation>;
  private listening;
  private readonly routes: readonly CompiledRoute[];

  constructor(options: RouterOptions) {
    this.routes = options.routes.map(compileRoute);
    this.current = new Signal(this.resolve(window.location.href));
    this.listening = false;

    const current = this.current;

    this.route = new Proxy({ ...current.peek() }, {
      get: (_, key) => Reflect.get(current.value, key),
      set: (_, key) => {
        console.warn(`[mana] The route is read-only; navigate with router.push() instead of setting "${String(key)}".`);

        return true;
      },
    });
  }

  back() {
    window.history.back();
  }

  forward() {
    window.history.forward();
  }

  go(delta: number) {
    window.history.go(delta);
  }

  // Provides the router to the app and registers its components. The first app to install it also starts
  // following the browser's back and forward buttons (popstate).
  install(app: Application) {
    app.provide(ROUTER, this);
    app.component("RouterLink", RouterLink);
    app.component("RouterView", RouterView);

    if(this.listening)
      return;

    this.listening = true;
    window.addEventListener("popstate", () => {
      this.current.value = this.resolve(window.location.href);
    });
  }

  // Goes to `target`, adding an entry to the browser's history. Resolves to whether it moved: going
  // where the app already is does nothing. It's a promise so guards (step 3) can wait before deciding.
  async push(target: RouteTarget) {
    return this.navigate(target, false);
  }

  // Goes to `target` in place of the current history entry.
  async replace(target: RouteTarget) {
    return this.navigate(target, true);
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
      params: match?.params ?? {},
      path: url.pathname,
      query: Object.fromEntries(url.searchParams),
    };
  }

  private navigate(target: RouteTarget, replace: boolean) {
    const location = this.resolve(target);

    if(location.fullPath == this.current.peek().fullPath)
      return false;

    if(!location.matched)
      console.warn(`[mana] No route matches "${location.path}".`);

    if(replace)
      window.history.replaceState(null, "", location.fullPath);
    else
      window.history.pushState(null, "", location.fullPath);

    this.current.value = location;

    return true;
  }
}
