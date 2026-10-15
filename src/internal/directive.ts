import { DirectiveDefinition } from "#parser";

const directives = {
  if: {
    argument: "forbidden",
    value: "required",
    modifiers: [],
  },
} as const satisfies { [key: string]: DirectiveDefinition; };
