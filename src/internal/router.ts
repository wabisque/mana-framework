import { inject, injectionKey } from "#internal/injection";
import type { CompiledRoute, RouteRecord, RouterOptions } from "#router";
import { Router } from "#router";

// What app.use(router) provides, for useRouter() and useRoute().
export const ROUTER = injectionKey<Router>("router");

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

// A route's path as a pattern: plain segments match themselves (escaped), `:name` matches one segment
// and captures it, and `*` on its own matches anything. A trailing slash is optional, so "/login/"
// matches "/login".
export function compileRoute(record: RouteRecord): CompiledRoute {
  if(record.path == "*")
    return { keys: [], pattern: /^.*$/s, record };

  const keys: string[] = [];
  const source = record.path
    .split("/")
    .filter(Boolean)
    .map(segment => {
      if(!segment.startsWith(":"))
        return RegExp.escape(segment);

      keys.push(segment.slice(1));

      return "([^/]+)";
    })
    .join("/");

  return { keys, pattern: new RegExp(`^/${source}/?$`), record };
}

// The first route, in the order written, whose pattern matches the path, with its params decoded.
export function matchRoute(routes: readonly CompiledRoute[], path: string) {
  for(const { keys, pattern, record } of routes) {
    const match = pattern.exec(path);

    if(match)
      return { record, params: Object.fromEntries(keys.map((key, index) => [key, decodeURIComponent(match[index + 1] ?? "")])) };
  }

  return null;
}
