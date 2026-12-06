import { Signal } from "@mana-js/reactivity";
import type { Application, ApplicationPlugin, Component } from "@mana-js/runtime";
import { DEVELOPMENT } from "@mana-js/shared/mode";
import { buildUrl, compileRoutes, matchRoute, ROUTER, routeIs, routeMiddleware } from "#internal/router";
import type {
  CompiledRoute,
  Middleware,
  NavigationGuard,
  NavigationResult,
  PageGuard,
  RouteLocation,
  RouteParams,
  RouteRecord,
  RouterErrorHandler,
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
  chain: [],
  components: [],
  matched: null,
  meta: {},
  name: null,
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
  private readonly current;
  private readonly errorHandlers: RouterErrorHandler[];
  private readonly guards: NavigationGuard[];
  private latest;
  private readonly loaded;
  private readonly loading;
  private readonly middlewares;
  private readonly names: ReadonlyMap<string, CompiledRoute>;
  private readonly pageGuards;
  private readonly ready;
  private readonly routes: readonly CompiledRoute[];
  private readonly settle;

  constructor(options: RouterOptions) {
    this.app = null;
    this.current = new Signal(START);
    this.errorHandlers = [];
    this.guards = [];
    this.latest = 0;
    this.loaded = new WeakMap<RouteRecord, Component>();
    this.loading = new WeakMap<RouteRecord, Promise<Component>>();
    this.middlewares = new Map<string, Middleware>();
    this.pageGuards = new Set<PageGuard>();
    this.routes = compileRoutes(options.routes);

    {
      const names = new Map<string, CompiledRoute>();

      for(const route of this.routes) {
        const { name } = route.record;

        if(name === undefined)
          continue;

        if(!names.has(name))
          names.set(name, route);
        else if(DEVELOPMENT)
          console.warn(`[mana] Two routes are named "${name}"; router.url("${name}") leads to the first.`);
      }

      this.names = names;
    }

    {
      // A promise's executor runs at once, so settle is its resolve by the time ready is set.
      let settle: (value: void) => void = () => {};

      this.ready = new Promise<void>(resolve => {
        settle = resolve;
      });
      this.settle = settle;
    }

    {
      const current = this.current;

      this.route = new Proxy({ ...START }, {
        get: (_, key) => Reflect.get(current.value, key),
        set: (_, key) => {
          if(DEVELOPMENT)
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

  // Adds a handler for navigations that fail rather than being cancelled: a route component that couldn't
  // be loaded (C13). Without any, the failure is logged. The function it returns removes it.
  onError(handler: RouterErrorHandler) {
    this.errorHandlers.push(handler);

    return () => {
      const index = this.errorHandlers.indexOf(handler);

      if(index != -1)
        this.errorHandlers.splice(index, 1);
    };
  }

  // Registers middleware under a name (Laravel's route middleware), for the routes that list it: those run
  // it, after the beforeEach() guards, with the parameters they wrote after the name. A name registered
  // again is replaced. The function it returns removes it.
  middleware(name: string, handler: Middleware) {
    if(DEVELOPMENT && this.middlewares.has(name))
      console.warn(`[mana] The middleware "${name}" was registered already; the new one replaces it.`);

    this.middlewares.set(name, handler);

    return () => {
      if(this.middlewares.get(name) == handler)
        this.middlewares.delete(name);
    };
  }

  // Registers a guard for the route at `depth` of the chain showing now (C18): onBeforeRouteLeave() and
  // onBeforeRouteUpdate() call it from a page's setup(). The function it returns removes it, which happens
  // when the page goes.
  pageGuard(kind: PageGuard["kind"], depth: number, guard: NavigationGuard) {
    const entry: PageGuard = { kind, depth, record: this.current.peek().chain[depth] ?? null, guard };

    this.pageGuards.add(entry);

    return () => void this.pageGuards.delete(entry);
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

  // Whether the current route matches any of `patterns`, as Laravel's request()->routeIs() and is() do:
  // router.is("accounts.*") by name, router.is("/settings/*") by path (see routeIs()). It reads the
  // current route, so a template or effect using it follows navigation.
  is(...patterns: string[]) {
    return routeIs(this.route, patterns);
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
    const url = new URL(typeof target == "string" ? target : "name" in target ? this.url(target.name, target.params) : target.path, window.location.href);

    if(typeof target != "string") {
      for(const [key, value] of Object.entries(target.query ?? {}))
        url.searchParams.set(key, value);

      url.hash = target.hash ?? "";
    }

    const match = matchRoute(this.routes, url.pathname);

    const chain = match?.route.chain ?? [];

    return {
      chain,
      components: chain.map(record => this.componentOf(record)),
      fullPath: url.pathname + url.search + url.hash,
      hash: url.hash,
      matched: match?.route.record ?? null,
      // A nested route's meta includes its parents', the innermost winning (C11).
      meta: Object.assign({}, ...chain.map(record => record.meta ?? {})),
      name: match?.route.record.name ?? null,
      params: match?.params ?? {},
      path: url.pathname,
      query: Object.fromEntries(url.searchParams),
    };
  }

  // The path to the route named `name`, with `params` filled in, as Laravel's route() helper builds it:
  // router.url("accounts.show", { id: 42 }) is "/accounts/42". A required param must be given (an optional
  // one may be left out) and fit its `where` constraint; params the path doesn't have go in the query
  // string. A name no route has throws.
  url(name: string, params?: RouteParams) {
    const route = this.names.get(name);

    if(!route)
      throw new Error(`[mana] No route is named "${name}".`);

    return buildUrl(name, route, params);
  }

  // Asks the guards, then the route's middleware, in order, and follows their redirects. Each navigation
  // is numbered: one that's overtaken by a newer one while a check waits gives up. Only then does the URL change (for "pop",
  // it already has: a cancelled one puts the URL back, a redirected one replaces it) and the route with it.
  private async navigate(target: RouteTarget, mode: NavigationMode, redirects = 0): Promise<boolean> {
    const id = ++this.latest;
    const from = this.current.peek();
    const to = this.resolve(target);

    if(to.fullPath == from.fullPath)
      return false;

    for(const check of this.checks(to, from)) {
      const result = await this.ask(check);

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
        if(DEVELOPMENT)
          console.warn(`[mana] Navigation to "${to.fullPath}" was redirected ${REDIRECT_LIMIT} times; cancelling it.`);

        return false;
      }

      return this.navigate(result, mode == "push" ? "push" : "replace", redirects + 1);
    }

    // The route's components, loaded if they're lazy (C13). A failure cancels the navigation and is
    // reported; a newer navigation that started meanwhile wins.
    let components: Component[];

    try {
      components = await Promise.all(to.chain.map(record => this.load(record)));
    } catch(error) {
      if(id != this.latest)
        return false;

      if(mode == "pop")
        window.history.replaceState(null, "", from.fullPath);

      this.fail(error, to);

      return false;
    }

    if(id != this.latest)
      return false;

    if(DEVELOPMENT && !to.matched)
      console.warn(`[mana] No route matches "${to.path}".`);

    if(mode == "push")
      window.history.pushState(null, "", to.fullPath);
    else if(mode == "replace" || window.location.pathname + window.location.search + window.location.hash != to.fullPath)
      window.history.replaceState(null, "", to.fullPath);

    this.current.value = { ...to, components };

    return true;
  }

  // A route's component if it's at hand: the one it names, or a lazy one that has arrived.
  private componentOf(record: RouteRecord) {
    return typeof record.component == "function" ? this.loaded.get(record) ?? null : record.component;
  }

  // A route's component, loading it the first time for a lazy route. Navigations that need it while it
  // loads share the one request; a failed one is tried again next time.
  private load(record: RouteRecord): Promise<Component> {
    const loader = record.component;

    if(typeof loader != "function")
      return Promise.resolve(loader);

    const pending = this.loaded.get(record) ?? this.loading.get(record);

    if(pending)
      return Promise.resolve(pending);

    const request = Promise.resolve()
      .then(loader)
      .then(loaded => {
        const component = "default" in loaded ? loaded.default : loaded;

        this.loaded.set(record, component);

        return component;
      })
      .finally(() => this.loading.delete(record));

    this.loading.set(record, request);

    return request;
  }

  // Tells the error handlers about a navigation that failed, or logs it without any.
  private fail(error: unknown, to: RouteLocation) {
    if(!this.errorHandlers.length)
      return void console.error(`[mana] Navigation to "${to.fullPath}" failed; it's cancelled.`, error);

    for(const handler of [...this.errorHandlers]) {
      try {
        handler(error, to);
      } catch(thrown) {
        console.error("[mana] A router error handler threw.", thrown);
      }
    }
  }

  // What a navigation to `to` asks, in Vue Router's order: the leave guards of the pages it takes away
  // (C18, the innermost first), the beforeEach() guards, the update guards of the pages it keeps, then the
  // middleware its route's chain lists. Middleware that isn't registered cancels the navigation, since
  // letting it through would skip whatever it was there to check.
  private checks(to: RouteLocation, from: RouteLocation) {
    const showing = [...this.pageGuards].filter(({ depth, record }) => record != null && from.chain[depth] == record);
    const leave = showing
      .filter(({ depth, kind, record }) => kind == "leave" && to.chain[depth] != record)
      .sort((a, b) => b.depth - a.depth)
      .map(({ guard }) => ({ label: "A leave guard", run: () => guard(to, from) }));
    const update = showing
      .filter(({ depth, kind, record }) => kind == "update" && to.chain[depth] == record)
      .map(({ guard }) => ({ label: "An update guard", run: () => guard(to, from) }));
    const guards = this.guards.map(guard => ({ label: "A navigation guard", run: () => guard(to, from) }));
    const middleware = routeMiddleware(to.chain).map(({ name, parameters }) => {
      const handler = this.middlewares.get(name);
      return {
        label: `The middleware "${name}"`,
        run: () => {
          if(handler)
            return handler(to, from, ...parameters);

          console.error(`[mana] The route "${to.path}" lists the middleware "${name}", which isn't registered (router.middleware("${name}", …)); the navigation is cancelled.`);

          return false;
        },
      };
    });

    return [...leave, ...guards, ...update, ...middleware];
  }

  // One check's answer, in the app's context. A check that throws cancels the navigation.
  private async ask({ label, run }: { label: string; run: () => NavigationResult | Promise<NavigationResult> }): Promise<NavigationResult> {
    try {
      return await (this.app ? this.app.runWithContext(run) : run());
    } catch(error) {
      console.error(`[mana] ${label} threw; the navigation is cancelled.`, error);

      return false;
    }
  }
}
