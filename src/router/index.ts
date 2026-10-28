import type { Component } from "#!";

export { default as Router } from "#router/Router";
export { default as RouterLink } from "#router/RouterLink";
export { default as RouterView } from "#router/RouterView";

// One route (C5): a path and the component shown there. A path is matched segment by segment: a plain
// segment matches itself, `:name` matches any one segment and passes it on as `params.name`, and `*` on
// its own matches any path, for a "not found" page. Routes are tried in the order written.
export interface RouteRecord {
  path: string;
  component: Component;
}

// Where the app is, as `useRoute()` gives it. `path` is the URL's path as written (still encoded);
// `params` are decoded. `matched` is the route that matched, or null when none did.
export interface RouteLocation {
  fullPath: string;
  hash: string;
  matched: RouteRecord | null;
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

export interface RouterOptions {
  routes: readonly RouteRecord[];
}

// A route with its path compiled into a pattern, and the names of the params it captures, in order.
export interface CompiledRoute {
  keys: readonly string[];
  pattern: RegExp;
  record: RouteRecord;
}
