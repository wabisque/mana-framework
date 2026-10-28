import { defineComponent } from "#internal/core";
import { useRoute } from "#internal/router";

// <router-view>: shows the current route's component, and swaps it as the app navigates. What's on its
// tag (a class, an id) passes on to that component's root (C10). With no route matched, it shows nothing.
export default defineComponent({
  name: "RouterView",
  setup() {
    return {
      route: useRoute(),
    };
  },
  template: /* HTML */ `<Component :is="route.matched?.component" />`,
});
