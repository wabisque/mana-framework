/*
 * A labelled input with an optional hint and its error message underneath
 * (the error takes the hint's place). With type="password"
 * it adds a Show/Hide toggle; each instance keeps its own revealed state, so
 * two password fields on one page toggle independently.
 *
 * Props: id, label (required), type ("text" by default), name, autocomplete,
 * placeholder, hint and error. modelValue is what m-model on the tag fills: native
 * m-model on the input is R8, and the link to the parent's value is C4.
 *
 * The "action" slot puts something at the end of the label row (a "Forgot
 * password?" link, say).
 *
 * setup() only holds what this component owns: `revealed`.
 */
import { ref } from "@mana-js/reactivity";
import { defineComponent } from "@mana-js/runtime";

export default defineComponent({
  props: {
    id: { type: String, required: true },
    label: { type: String, required: true },
    type: { type: String, default: "text" },
    name: { type: String },
    autocomplete: { type: String },
    placeholder: { type: String },
    hint: { type: String },
    error: { type: String },
    modelValue: { type: String, default: "" },
  },
  setup() {
    const revealed = ref(false);

    return {
      revealed,
    };
  },
  template: /* HTML */ `
<div class="field">
  <div class="label-row">
    <label :for="id">{{ label }}</label>
    <slot name="action"></slot>
  </div>
  <div :class="{ pw: type === 'password' }">
    <input :id="id" :name="name" :type="revealed ? 'text' : type" :autocomplete="autocomplete" :placeholder="placeholder" :spellcheck="type === 'text'" :aria-describedby="(hint ? id + '-hint ' : '') + id + '-error'" :aria-invalid="!!error" m-model="modelValue">
    <button type="button" class="pw-toggle" m-if="type === 'password'" :aria-pressed="revealed" :aria-label="revealed ? 'Hide password' : 'Show password'" @click="revealed = !revealed;">{{ revealed ? 'Hide' : 'Show' }}</button>
  </div>
  <p class="hint" :id="id + '-hint'" m-if="hint">{{ hint }}</p>
  <p class="error" :id="id + '-error'" m-if="error">{{ error }}</p>
</div>
`,
});
