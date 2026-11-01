import { defineComponent } from "#internal/core";
import { inject, injectionKey, provide } from "#internal/injection";
import { useRoute } from "#internal/router";

// How deep a <RouterView> is among <RouterView>s: each provides its own depth plus one to what it renders.
const DEPTH = injectionKey<number>("router view depth");

// <RouterView>: shows one route of the current chain and swaps it as the app navigates. The outermost
// shows the outermost route; a <RouterView> inside that route's component shows the next one in (C11), and
// so on. What's on its tag (a class, an id) passes on to that component's root (C10). With nothing at its
// depth, it shows nothing. A component that stays the same across a navigation (a layout around child
// pages) isn't rebuilt. A lazy route's component (C13) is there by the time the route is: the router loads
// it before it navigates.
export default defineComponent({
  name: "RouterView",
  setup() {
    const depth = inject(DEPTH, 0);

    provide(DEPTH, depth + 1);

    return {
      depth,
      route: useRoute(),
    };
  },
  template: /* HTML */ `<Component :is="route.components[depth]" />`,
});
