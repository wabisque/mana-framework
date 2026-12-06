import { own } from "@mana-js/reactivity/internal/tracking";
import { inject, injectionKey } from "@mana-js/runtime/internal/injection";
import { escapeRegExp } from "@mana-js/shared";
import { DEVELOPMENT } from "@mana-js/shared/mode";
import type {
  CompiledRoute,
  NavigationGuard,
  PageGuard,
  RouteParams,
  RouteRecord,
  RouterOptions,
  RouteSegment,
  RouteTarget,
} from "#router";
import { Router } from "#router";

// What app.use(router) provides, for useRouter() and useRoute().
export const ROUTER = injectionKey<Router>("router");

// How deep a <RouterView> is among <RouterView>s: each provides its own depth plus one to what it renders,
// so a page (and anything inside it) knows which route of the chain is its own (C18).
export const ROUTER_VIEW_DEPTH = injectionKey<number>("router view depth");

// A path segment that's a param, Laravel's way: `{id}`, or `{id?}` when it may be left out.
const PARAM = /^\{(?<name>[A-Za-z_][A-Za-z0-9_]*)(?<optional>\??)\}$/;

// What a param matches without a `where` constraint: one segment.
const SEGMENT = "[^/]+";

export function createRouter(options: RouterOptions) {
  return new Router(options);
}

// The app's router, in setup(). Without one installed it throws: there's nothing sensible to hand back.
export function useRouter() {
  const router = inject(ROUTER, null);

  if(!router)
    throw new Error("[mana] useRouter() needs a router installed: app.use(createRouter({ routes })).");

  return router;
}

// Where the app is, in setup(): read-only, and reactive, so the template and effects follow navigation.
export function useRoute() {
  return useRouter().route;
}

// Asks before the page this is called in goes (C18, Vue Router's): in a page's setup(), or a component's
// inside it. The guard gets where the navigation goes and where it comes from, and gives false to stay, true
// (or nothing) to go, somewhere else to go there instead, or a promise of any of them — time to ask in a
// dialog. It runs whenever a navigation would take the page away, the back button included, and stops when
// the page goes. Reloading or closing the tab is the browser's beforeunload, which no router sees.
export function onBeforeRouteLeave(guard: NavigationGuard) {
  addPageGuard("leave", guard, "onBeforeRouteLeave");
}

// The same, when the page stays but its route changes: new params (`/accounts/1/edit` → `/accounts/2/edit`)
// or query, or a route nested inside it changing.
export function onBeforeRouteUpdate(guard: NavigationGuard) {
  addPageGuard("update", guard, "onBeforeRouteUpdate");
}

function addPageGuard(kind: PageGuard["kind"], guard: NavigationGuard, label: string) {
  const router = inject(ROUTER, null);
  const depth = inject(ROUTER_VIEW_DEPTH, 0) - 1;

  if(!router || depth < 0) {
    if(DEVELOPMENT)
      console.warn(`[mana] ${label}() only works in setup(), in a page a <RouterView> shows or a component inside one.`);

    return;
  }

  const remove = router.pageGuard(kind, depth, guard);

  own({ dispose: remove });
}

// Every route, nested ones included, with its full path compiled (C11), in the order they're tried: a
// route's children (and theirs) before the route itself, so `{ path: "/", children: [{ path: "" }] }`
// matches the child. A route's `where` applies to its children's params too, theirs winning.
export function compileRoutes(records: readonly RouteRecord[], parent: { path: string; chain: readonly RouteRecord[] } = { path: "", chain: [] }): CompiledRoute[] {
  return records.flatMap(record => {
    const path = record.path.startsWith("/") || record.path == "*" && !parent.path ? record.path : joinPaths(parent.path, record.path);
    const chain = [...parent.chain, record];
    const routes = [
      ...compileRoutes(record.children ?? [], { path, chain }),
      compileRoute(path, chain),
    ];

    // A constraint on a param that neither the route nor its children have is most likely a typo.
    for(const name of Object.keys(record.where ?? {})) {
      if(DEVELOPMENT && !routes.some(route => route.segments.some(segment => segment.type == "param" && segment.name == name)))
        console.warn(`[mana] The route "${path}" constrains {${name}} in its \`where\`, but neither it nor its children have that param.`);
    }

    return routes;
  });
}

// A full path as a pattern: plain segments match themselves (escaped), `{name}` matches one segment (or
// what its `where` constraint says) and captures it, `{name?}` the same or nothing, and `*` matches the
// rest (on its own, any path). A trailing slash is optional, so "/login/" matches "/login".
// Each param is captured by a named group (`p0`, `p1`…), so a constraint with groups of its own doesn't
// throw the others off.
function compileRoute(path: string, chain: readonly RouteRecord[]): CompiledRoute {
  const record = chain.at(-1);

  if(!record)
    throw new Error("A route needs a record.");

  if(path == "*")
    return { chain, pattern: /^.*$/s, record, segments: [{ type: "rest" }] };

  const where: Readonly<Record<string, string>> = Object.assign({}, ...chain.map(record => record.where ?? {}));
  const segments = path.split("/").filter(Boolean).map((text, index) => compileSegment(path, text, index, where));
  const source = segments.map(segment => {
    switch(segment.type) {
      case "text":
        return `/${escapeRegExp(segment.text)}`;
      case "rest":
        return "/.*";
      case "param": {
        const capture = `/(?<${segment.group}>${segment.constraint ? `(?:${segment.constraint.source})` : SEGMENT})`;

        return segment.optional ? `(?:${capture})?` : capture;
      }
    }
  });

  {
    const names = segments.flatMap(segment => segment.type == "param" ? [segment.name] : []);
    const twice = names.find((name, index) => names.indexOf(name) != index);

    if(twice)
      throw new Error(`[mana] The route "${path}" has {${twice}} twice; each param needs its own name.`);
  }

  return { chain, pattern: new RegExp(`^${source.join("")}/?$`, "s"), record, segments };
}

// One segment of a route's path, read: plain text, `*`, or a param. A param takes the whole segment.
function compileSegment(path: string, text: string, index: number, where: Readonly<Record<string, string>>): RouteSegment {
  if(text == "*")
    return { type: "rest" };

  if(text.startsWith(":"))
    throw new Error(`[mana] The route "${path}" writes a param as "${text}"; Mana writes params Laravel's way: "{${text.slice(1)}}" (or "{${text.slice(1)}?}" when it may be left out).`);

  const param = PARAM.exec(text)?.groups;

  if(!param) {
    if(text.includes("{") || text.includes("}"))
      throw new Error(`[mana] The route "${path}" has "${text}"; a param is a whole segment, "{name}" or "{name?}", named with letters, digits and _.`);

    return { type: "text", text };
  }

  const name = param.name ?? "";
  const constraint = where[name];

  return {
    type: "param",
    constraint: constraint === undefined ? null : compileConstraint(path, name, constraint),
    group: `p${index}`,
    name,
    optional: param.optional == "?",
  };
}

// A `where` constraint as a pattern, with a clearer error than RegExp's when it isn't one.
function compileConstraint(path: string, name: string, constraint: string) {
  try {
    return new RegExp(constraint, "s");
  } catch(error) {
    throw new Error(`[mana] The route "${path}" constrains {${name}} with "${constraint}", which isn't a regular expression.`, { cause: error });
  }
}

// A child's path after its parent's: ("/", "accounts") is "/accounts", ("/accounts", "") is "/accounts".
function joinPaths(parent: string, child: string) {
  const joined = [parent, child].filter(Boolean).join("/").replace(/\/{2,}/g, "/");

  return joined.startsWith("/") ? joined : `/${joined}`;
}

// The first route, in the order tried, whose pattern matches the path, with its params decoded. An
// optional param that was left out isn't among them.
export function matchRoute(routes: readonly CompiledRoute[], path: string) {
  for(const route of routes) {
    const match = route.pattern.exec(path);

    if(!match)
      continue;

    const groups = match.groups ?? {};
    const params: Record<string, string> = {};

    for(const segment of route.segments) {
      const value = segment.type == "param" ? groups[segment.group] : undefined;

      if(segment.type == "param" && value !== undefined)
        params[segment.name] = decodeURIComponent(value);
    }

    return { route, params };
  }

  return null;
}

// The path to a named route with `params` filled in, as Laravel's route() builds it: a required param
// must be given, an optional one may be left out (its segment with it), and a param with a `where`
// constraint must fit it. Params the path doesn't have go in the query string.
export function buildUrl(name: string, route: CompiledRoute, params: RouteParams = {}) {
  const query = new URLSearchParams();
  const used = new Set<string>();
  const path = route.segments.map(segment => {
    switch(segment.type) {
      case "text":
        return `/${segment.text}`;
      case "rest":
        throw new Error(`[mana] router.url("${name}"): the route's path has "*", which a URL can't be built for.`);
      case "param": {
        used.add(segment.name);

        const given = params[segment.name];
        const value = given === undefined ? "" : String(given);

        if(!value) {
          if(segment.optional)
            return "";

          throw new Error(`[mana] router.url("${name}") needs {${segment.name}}.`);
        }

        if(!segment.constraint)
          return `/${encodeURIComponent(value)}`;

        if(!new RegExp(`^(?:${segment.constraint.source})$`, "s").test(value))
          throw new Error(`[mana] router.url("${name}"): ${JSON.stringify(value)} doesn't fit {${segment.name}}'s constraint, ${segment.constraint.source}.`);

        // The constraint decides what the value may hold, slashes included (Laravel's `.*`), so those stay.
        return `/${value.split("/").map(encodeURIComponent).join("/")}`;
      }
    }
  }).join("");

  for(const [key, value] of Object.entries(params)) {
    if(!used.has(key))
      query.set(key, String(value));
  }

  const search = query.toString();

  return `${path || "/"}${search ? `?${search}` : ""}`;
}

// The middleware a route runs, by the names its chain lists, outermost first and each once:
// `"role:admin,owner"` is "role" with the parameters "admin" and "owner", as in Laravel.
export function routeMiddleware(chain: readonly RouteRecord[]) {
  const listed = new Set(chain.flatMap(record => typeof record.middleware == "string" ? [record.middleware] : record.middleware ?? []));

  return [...listed].map(entry => {
    const colon = entry.indexOf(":");

    return colon == -1
      ? { name: entry, parameters: [] }
      : { name: entry.slice(0, colon), parameters: entry.slice(colon + 1).split(",") };
  });
}

// A target given as data (<RouterLink :to>), checked: a URL, `{ path }`, or `{ name, params }`, each with
// an optional `query` and `hash`.
export function routeTarget(value: unknown): RouteTarget {
  if(typeof value == "string")
    return value;

  if(!isRecord(value))
    throw new TypeError("[mana] A route target is a URL, { path }, or { name, params }.");

  const query = value.query === undefined ? undefined : stringRecord(value.query, "query");
  const hash = value.hash === undefined ? undefined : targetString(value.hash, "hash");

  if(typeof value.name == "string")
    return { name: value.name, params: value.params === undefined ? undefined : paramRecord(value.params), query, hash };

  if(typeof value.path == "string")
    return { path: value.path, query, hash };

  throw new TypeError("[mana] A route target needs a `path` or a route `name`.");
}

// Whether a route matches any of `patterns`, as Laravel's routeIs() and is() do: a pattern starting with
// "/" matches the path (decoded, trailing slash aside), any other the route's name (an unnamed route never
// matches one); `*` matches anything, so "accounts.*" is every route named accounts.something and
// "/settings/*" every path under /settings. Used by router.is() and <RouterView keep-alive> (C14).
export function routeIs(route: { readonly name: string | null; readonly path: string }, patterns: readonly string[]) {
  const trim = (path: string) => path.length > 1 ? path.replace(/\/+$/, "") : path;
  let path = route.path;

  try {
    path = decodeURI(path);
  } catch {
    // A malformed escape: matched as written.
  }

  return patterns.some(pattern => pattern.startsWith("/")
    ? globPattern(trim(pattern)).test(trim(path))
    : route.name != null && globPattern(pattern).test(route.name));
}

// A route pattern with `*` wildcards as a regular expression matching it whole.
function globPattern(pattern: string) {
  return new RegExp(`^${pattern.split("*").map(part => escapeRegExp(part)).join(".*")}$`, "s");
}

// Route patterns as <RouterView keep-alive> takes them: "dashboard, accounts.*", or an array of them.
// true (a bare `keep-alive`) is every route, and false or nothing none.
export function routePatterns(value: unknown): readonly string[] | "all" | null {
  if(value === true)
    return "all";

  if(typeof value == "string")
    return value.split(",").map(pattern => pattern.trim()).filter(Boolean);

  if(Array.isArray(value))
    return value.filter((pattern): pattern is string => typeof pattern == "string");

  return null;
}

// Whether a link to `target` is active at `current` (C11): the same path, or one below it (`/accounts` at
// `/accounts/42`). The root is only active on itself, or every link to it would be.
export function isActivePath(current: string, target: string) {
  const trim = (path: string) => path.length > 1 ? path.replace(/\/+$/, "") : path;
  const here = trim(current);
  const there = trim(target);

  return here == there || (there != "/" && here.startsWith(`${there}/`));
}


function isRecord(value: unknown): value is Readonly<Record<string, unknown>> {
  return typeof value == "object" && value != null && !Array.isArray(value);
}

function targetString(value: unknown, field: string) {
  if(typeof value != "string")
    throw new TypeError(`[mana] A route target's \`${field}\` is a string.`);

  return value;
}

function stringRecord(value: unknown, field: string) {
  const entries = isRecord(value) ? Object.entries(value) : null;

  if(!entries || !entries.every((entry): entry is [string, string] => typeof entry[1] == "string"))
    throw new TypeError(`[mana] A route target's \`${field}\` is an object of strings.`);

  return Object.fromEntries(entries);
}

function paramRecord(value: unknown): RouteParams {
  const entries = isRecord(value) ? Object.entries(value) : null;

  if(!entries || !entries.every((entry): entry is [string, string | number] => typeof entry[1] == "string" || typeof entry[1] == "number"))
    throw new TypeError("[mana] A route target's `params` is an object of strings and numbers.");

  return Object.fromEntries(entries);
}
