import type { Component } from "#!";
import { defineComponent } from "#internal/core";
import { inject, injectionKey, provide } from "#internal/injection";
import { computed, effect } from "#internal/reactivity";
import { routeIs, routePatterns, useRoute } from "#internal/router";

// How deep a <RouterView> is among <RouterView>s: each provides its own depth plus one to what it renders.
const DEPTH = injectionKey<number>("router view depth");

// <RouterView>: shows one route of the current chain and swaps it as the app navigates. The outermost
// shows the outermost route; a <RouterView> inside that route's component shows the next one in (C11), and
// so on. What's on its tag (a class, an id) passes on to that component's root (C10). With nothing at its
// depth, it shows nothing. A component that stays the same across a navigation (a layout around child
// pages) isn't rebuilt. A lazy route's component (C13) is there by the time the route is: the router loads
// it before it navigates.
// `keep-alive` keeps the pages it leaves (C14), so they're as they were when the app comes back to them:
// `keep-alive="dashboard, accounts.*, /settings/*"` picks them by route name or by path, as Laravel's
// routeIs() and is() do (routeIs()), so unnamed routes can be kept too; a bare `keep-alive` keeps every page.
// `max` is how many it keeps at most, the page showing included. It's <KeepAlive> around its
// `<Component :is>`, with a test that asks which route each page was last shown for.
export default defineComponent({
  name: "RouterView",
  props: {
    keepAlive: { type: [Boolean, String, Array] },
    max: { type: Number },
  },
  setup(props) {
    const depth = inject(DEPTH, 0);
    const route = useRoute();

    provide(DEPTH, depth + 1);

    // The route each page was last shown for, to test it when the page is left.
    const shownFor = new WeakMap<Component, { name: string | null; path: string }>();

    effect(() => {
      const component = route.components[depth];

      if(component)
        shownFor.set(component, { name: route.name, path: route.path });
    });

    // A new test whenever `keep-alive` changes, so <KeepAlive> drops the pages it no longer keeps.
    const keeps = computed(() => {
      const patterns = routePatterns(props.keepAlive);

      return (component: Component) => {
        const shown = shownFor.get(component);

        return patterns == "all" || (patterns != null && shown != null && routeIs(shown, patterns));
      };
    });

    return {
      depth,
      keeps,
      route,
    };
  },
  template: /* HTML */ `<KeepAlive :include="keeps" :max="max"><Component :is="route.components[depth]" /></KeepAlive>`,
});
