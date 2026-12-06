import { computed } from "@mana-js/reactivity/internal/reactivity";
import { defineComponent } from "@mana-js/runtime/internal/core";
import { isActivePath, routeTarget, useRouter } from "#internal/router";

// <RouterLink to="/register">, or <RouterLink :to="{ name: 'accounts.show', params: { id } }">: a link
// that navigates without reloading. It's a real `<a href>`, so it
// can be opened in a new tab, and a click that means that (a modifier key, another button,
// `target="_blank"`) is left to the browser. `replace` replaces the current history entry instead.
// It carries `router-link-active` when the current path is where it leads or below it (C11: Accounts is
// active on /accounts/42; a link to / only on / itself), and `router-link-exact-active` with
// `aria-current="page"` when the path is the same.
export default defineComponent({
  name: "RouterLink",
  props: {
    to: { type: [String, Object], required: true },
    replace: { type: Boolean },
  },
  setup(props) {
    const router = useRouter();
    const destination = computed(() => routeTarget(props.to));
    const target = computed(() => router.resolve(destination.value));
    const active = computed(() => isActivePath(router.route.path, target.value.path));
    const exact = computed(() => router.route.path == target.value.path);

    function navigate(event: MouseEvent) {
      const opensElsewhere = event.currentTarget instanceof Element && event.currentTarget.getAttribute("target") == "_blank";

      if(event.defaultPrevented || event.button != 0 || event.metaKey || event.altKey || event.ctrlKey || event.shiftKey || opensElsewhere)
        return;

      event.preventDefault();
      void (props.replace ? router.replace(destination.value) : router.push(destination.value));
    }

    return {
      active,
      exact,
      navigate,
      target,
    };
  },
  template: /* HTML */ `
<a :href="target.fullPath" :class="{ 'router-link-active': active, 'router-link-exact-active': exact }" :aria-current="exact ? 'page' : null" @click="navigate"><Slot /></a>`,
});
