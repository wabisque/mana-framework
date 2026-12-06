
import type { Component } from "@mana-js/runtime";
import type RouterLink from "#router/RouterLink";
import type RouterView from "#router/RouterView";
export { default as Router } from "#router/Router";
export { default as RouterLink } from "#router/RouterLink";
export { default as RouterView } from "#router/RouterView";

// RouterLink and RouterView are the app's, wherever the router's installed, so templates' checks know them
// by name (F17).
declare module "@mana-js/runtime" {
  interface ManaComponents {
    RouterLink: typeof RouterLink;
    RouterView: typeof RouterView;
  }
}

// One route (C5): a path and the component shown there. The component can be loaded only when it's first
// needed (C13): `component: () => import("@/views/Accounts")` (a module whose default export is the
// component, or a promise of the component itself). The router loads it while navigating, after the
// guards and middleware, so a navigation they redirect downloads nothing; the current page stays until
// it's there. Paths are written Laravel's way: a plain segment
// matches itself, `{id}` matches any one segment and passes it on as `params.id`, `{id?}` the same but may
// be left out (`/reports/{year?}` matches /reports and /reports/2026), and `*` on its own matches any
// path, for a "not found" page (a last segment `*` matches the rest). Routes are tried in the order
// written.
// - `where` constrains params with regular expressions, as Laravel's ->where() does: `{ id: "\\d+" }`
//   only matches digits, so /accounts/new can go elsewhere. `".*"` lets a last param take slashes too.
// - `name` lets the app refer to the route without its path: router.url("accounts.show", { id: 42 }),
//   push({ name, params }), <RouterLink :to="{ name, params }">.
// - `middleware` names what runs before the route is entered (router.middleware()), in order, after the
//   beforeEach() guards: `"auth"`, or `["auth", "role:admin"]` (a name, then parameters after `:`).
// - `meta` is anything else the app wants to know about the route (`{ title: "Accounts" }`).
// A route can have `children` (C11): their paths continue the parent's (`""` is the parent's own path,
// `"accounts"` under `"/"` is `/accounts`; one starting with `/` stands alone), and the parent's component
// shows the child's through a nested <RouterView>. They're the parent's group: its middleware runs for
// them first, its `where` applies to their params, and its meta to them (a child's own winning where both
// set the same key). A child is tried before its parent.
export interface RouteRecord {
  path: string;
  component: Component | RouteComponentLoader;
  name?: string;
  where?: Readonly<Record<string, string>>;
  middleware?: string | readonly string[];
  meta?: RouteMeta;
  children?: readonly RouteRecord[];
}

// Loads a route's component when it's first needed: `() => import("@/views/Accounts")`.
export type RouteComponentLoader = () => Promise<Component | { default: Component }>;

// Hears what went wrong in a navigation that couldn't finish, a component that failed to load (C13): the
// navigation is cancelled, and the page stays where it was.
export type RouterErrorHandler = (error: unknown, to: RouteLocation) => void;

export type RouteMeta = Readonly<Record<string, unknown>>;

// The params given for a named route: numbers are written as they print.
export type RouteParams = Readonly<Record<string, string | number>>;

// Where the app is, as `useRoute()` gives it. `path` is the URL's path as written (still encoded);
// `params` are decoded (an optional one that was left out is missing). `matched` is the route that
// matched, or null when none did (and before the first navigation), and `name` is its name; `chain` is it
// with the routes it's nested in, outermost first, and `components` their components, by the same index
// (each <RouterView> shows one, by depth) — null for one that hasn't been loaded, which only a location
// from resolve() can have; and `meta` is the chain's meta, merged (empty without any).
export interface RouteLocation {
  chain: readonly RouteRecord[];
  components: readonly (Component | null)[];
  fullPath: string;
  hash: string;
  matched: RouteRecord | null;
  meta: RouteMeta;
  name: string | null;
  params: Readonly<Record<string, string>>;
  path: string;
  query: Readonly<Record<string, string>>;
}

// Where to go: a URL ("/accounts?page=2#top", or relative to the current one, like a link's href), the
// same in parts, or a named route with its params.
export type RouteTarget = string | {
  path: string;
  query?: Readonly<Record<string, string>> | undefined;
  hash?: string | undefined;
} | {
  name: string;
  params?: RouteParams | undefined;
  query?: Readonly<Record<string, string>> | undefined;
  hash?: string | undefined;
};

// Runs before every navigation, the first one included (C5). It says where the navigation goes by what it
// returns: nothing or true lets it through, false cancels it, and a target redirects there instead (the
// guards then run again for the new target). It may return a promise, to wait for something first.
// Guards run in the app's context, so inject() works at their start, as in setup().
export type NavigationGuard = (to: RouteLocation, from: RouteLocation) => NavigationResult | Promise<NavigationResult>;

// A guard registered under a name (router.middleware()), for the routes that list it. It answers as a
// guard does, and gets the parameters the route wrote after the name (`"role:admin,owner"`).
export type Middleware = (to: RouteLocation, from: RouteLocation, ...parameters: string[]) => NavigationResult | Promise<NavigationResult>;

export type NavigationResult = boolean | RouteTarget | undefined | void;

// A guard a page registered (C18) with onBeforeRouteLeave() or onBeforeRouteUpdate(): it belongs to the
// route at `depth` of the chain that was showing then (`record`), and runs when a navigation would take that
// route away ("leave") or keep it with something else changing ("update").
export interface PageGuard {
  kind: "leave" | "update";
  depth: number;
  record: RouteRecord | null;
  guard: NavigationGuard;
}

export interface RouterOptions {
  routes: readonly RouteRecord[];
}

// A route with its full path read into segments and compiled into a pattern, and the routes it's nested
// in, itself last.
export interface CompiledRoute {
  chain: readonly RouteRecord[];
  pattern: RegExp;
  record: RouteRecord;
  segments: readonly RouteSegment[];
}

// One segment of a compiled route's path: text, `*`, or a param, with the group that captures it and
// its `where` constraint, if any.
export type RouteSegment =
  | { type: "text"; text: string }
  | { type: "rest" }
  | { type: "param"; constraint: RegExp | null; group: string; name: string; optional: boolean };
