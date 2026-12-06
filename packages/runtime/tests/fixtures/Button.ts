/*
 * A plain button.
 *
 * Its template uses the native <button>. Lowercase tags look for an element
 * before a component, so that tag can't resolve back to this component.
 *
 * Everything comes from its parent as props, and the template reads them
 * directly, so it needs no setup(). `label` is a prop for now, since there's
 * no way yet to pass markup into a component (C9).
 */
import { defineComponent } from "@mana-js/runtime";

export default defineComponent({
  props: {
    type: { type: String, default: "button" },
    label: { type: String, default: "" },
    disabled: { type: Boolean, default: false },
  },
  template: /* HTML */ `<button class="btn primary" :type="type" :disabled="disabled">{{ label }}</button>`,
});
