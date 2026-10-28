import { defineComponent } from "#internal/core";
import { computed } from "#internal/reactivity";
import { useRouter } from "#internal/router";

// <router-link to="/register">: a link that navigates without reloading. It's a real `<a href>`, so it
// can be opened in a new tab, and a click that means that (a modifier key, another button,
// `target="_blank"`) is left to the browser. `replace` replaces the current history entry instead.
// It carries `router-link-active` when the current route is the one it leads to, and
// `router-link-exact-active` with `aria-current="page"` when the path is the same too.
export default defineComponent({
  name: "RouterLink",
  props: {
    to: { type: String, required: true },
    replace: { type: Boolean },
  },
  setup(props) {
    const router = useRouter();
    const target = computed(() => router.resolve(props.to));
    const active = computed(() => router.route.matched != null && router.route.matched === target.value.matched);
    const exact = computed(() => router.route.path == target.value.path);

    function navigate(event: MouseEvent) {
      const opensElsewhere = event.currentTarget instanceof Element && event.currentTarget.getAttribute("target") == "_blank";

      if(event.defaultPrevented || event.button != 0 || event.metaKey || event.altKey || event.ctrlKey || event.shiftKey || opensElsewhere)
        return;

      event.preventDefault();
      void (props.replace ? router.replace(props.to) : router.push(props.to));
    }

    return {
      active,
      exact,
      navigate,
      target,
    };
  },
  template: /* HTML */ `
<a :href="target.fullPath" :class="{ 'router-link-active': active, 'router-link-exact-active': exact }" :aria-current="exact ? 'page' : null" @click="navigate">
  <Slot />
</a>`,
});
