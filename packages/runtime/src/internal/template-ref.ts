import type { TemplateParameter } from "@mana-js/parser";
import type { Computed } from "@mana-js/reactivity";
import { computed } from "@mana-js/reactivity/internal/reactivity";
import { DEVELOPMENT } from "@mana-js/shared/mode";
import type TemplateRefs from "#renderer/TemplateRefs";

// The template refs of the component whose setup() is running, if any.
let CURRENT: TemplateRefs | null = null;

// Runs `callback` (a component's setup()) with `refs` as where useTemplateRef() asks; null for code with
// no template of its own (a store's setup).
export function collectTemplateRefs<TResult>(refs: TemplateRefs | null, callback: () => TResult): TResult {
  const previous = CURRENT;

  CURRENT = refs;

  try {
    return callback();
  } finally {
    CURRENT = previous;
  }
}

// What `ref="name"` in the tag's own parameters names (C17), or null. Only the plain attribute counts: a
// bound `:ref` warns and is ignored.
export function templateRefName(parameters: readonly TemplateParameter[], tag: string) {
  for(const parameter of parameters) {
    if(parameter.type == "attribute" && parameter.key == "ref")
      return parameter.value ?? "";

    if(DEVELOPMENT && parameter.type == "directive" && !parameter.isCustom && parameter.name == "bind" && parameter.argument == "ref")
      console.warn(`[mana] <${tag}> has :ref; only a plain ref="name" is supported, so it's ignored.`);
  }

  return null;
}

// The element (or a component's public instance) `ref="name"` marks in this component's template (C17),
// for setup() to use without returning it: null until it's built and once it's gone, a list inside an
// m-for row. Given a type, it's that type or null, checked as it's filled; given only a type argument, it's
// typed so but not checked (F16):
//   const field = useTemplateRef("field", HTMLInputElement);   // field.value?.focus()
//   const field = useTemplateRef<HTMLInputElement>("field");
export function useTemplateRef<TValue = unknown>(name: string): Computed<TValue | null>;
export function useTemplateRef<TValue extends object>(name: string, type: abstract new (...args: never[]) => TValue): Computed<TValue | null>;
export function useTemplateRef(name: string, type?: abstract new (...args: never[]) => object) {
  if(!CURRENT) {
    if(DEVELOPMENT)
      console.warn("[mana] useTemplateRef() only works in a component's setup().");

    return computed(() => null);
  }

  const slot = CURRENT.declare(name);

  return type ? computed(() => slot.value instanceof type ? slot.value : null) : computed(() => slot.value);
}
