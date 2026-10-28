import type { Component } from "#!";

export { default as Router } from "#router/Router";
export { default as RouterLink } from "#router/RouterLink";
export { default as RouterView } from "#router/RouterView";

// One route (C5): a path and the component shown there. A path is matched segment by segment: a plain
// segment matches itself, `:name` matches any one segment and passes it on as `params.name`, and `*` on
// its own matches any path, for a "not found" page. Routes are tried in the order written. `meta` is
// anything the app wants to know about the route, for its guards (`{ signedIn: true }`).
export interface RouteRecord {
  path: string;
  component: Component;
  meta?: RouteMeta;
}

export type RouteMeta = Readonly<Record<string, unknown>>;

// Where the app is, as `useRoute()` gives it. `path` is the URL's path as written (still encoded);
// `params` are decoded. `matched` is the route that matched, or null when none did (and before the
// first navigation), and `meta` is its meta (empty without one).
export interface RouteLocation {
  fullPath: string;
  hash: string;
  matched: RouteRecord | null;
  meta: RouteMeta;
  params: Readonly<Record<string, string>>;
  path: string;
  query: Readonly<Record<string, string>>;
}

// Where to go: a URL ("/accounts?page=2#top", or relative to the current one, like a link's href), or the
// same in parts.
export type RouteTarget = string | {
  path: string;
  query?: Readonly<Record<string, string>>;
  hash?: string;
};

// Runs before every navigation, the first one included (C5). It says where the navigation goes by what it
// returns: nothing or true lets it through, false cancels it, and a target redirects there instead (the
// guards then run again for the new target). It may return a promise, to wait for something first.
// Guards run in the app's context, so inject() works at their start, as in setup().
export type NavigationGuard = (to: RouteLocation, from: RouteLocation) => NavigationResult | Promise<NavigationResult>;

export type NavigationResult = boolean | RouteTarget | undefined | void;

export interface RouterOptions {
  routes: readonly RouteRecord[];
}

// A route with its path compiled into a pattern, and the names of the params it captures, in order.
export interface CompiledRoute {
  keys: readonly string[];
  pattern: RegExp;
  record: RouteRecord;
}
