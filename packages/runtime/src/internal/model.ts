import type { WritableComputed } from "@mana-js/reactivity";
import { computed } from "@mana-js/reactivity/internal/reactivity";
import { DEVELOPMENT } from "@mana-js/shared/mode";

// A model prop's value as one that can be written (F14): reading it reads the prop; writing it writes the
// prop, which, for a prop declared with `model: true`, writes the value m-model on the component's tag
// links. What `<script setup>`'s defineModel() gives. `const value = useModel(props, "modelValue")`.
export function useModel<TProps extends object, TName extends keyof TProps & string>(props: TProps, name: TName): WritableComputed<TProps[TName]> {
  return computed({
    get: () => props[name],
    set: value => {
      if(!Reflect.set(props, name, value) && DEVELOPMENT)
        console.warn(`[mana] useModel(): "${name}" can't be written: only a prop declared with model: true can.`);
    },
  });
}
