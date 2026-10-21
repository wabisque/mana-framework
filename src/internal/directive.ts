import type { ScriptExtract } from "#parser";

export interface DirectiveDefinition {
  argument: DirectiveDefinitionCriterion;
  value: DirectiveDefinitionCriterion;
  modifiers?: readonly string[];
}

export type DirectiveDefinitionCriterion = "forbidden" | "optional" | "required";

const DEFINITIONS = {
  bind: {
    argument: "optional",
    value: "optional",
    modifiers: [],
  },
  if: {
    argument: "forbidden",
    value: "required",
    modifiers: [],
  },
} as const satisfies Record<string, DirectiveDefinition>;

const ALIASES = {
  ":": "bind"
} as const satisfies Record<string, string>;

export function directiveAliasPattern() {
  return `(?:${Object.keys(ALIASES)
    .map(RegExp.escape.bind(RegExp))
    .join("|")})`;
}

export function isCustomDirective(name: string) {
  return !isDirectiveName(name);
}

export function isDirectiveName(name: string): name is keyof typeof DEFINITIONS {
  return Object.hasOwn(DEFINITIONS, name);
}

export function isDirectiveAlias(alias: string): alias is keyof typeof ALIASES {
  return Object.hasOwn(ALIASES, alias);
}

export function resolveDirectiveAlias(alias: string) {
  if(!isDirectiveAlias(alias))
    throw new Error(`Unknown directive alias: ${alias}`);

  return ALIASES[alias];
}

export function resolveDirectiveDefinition(name: string): DirectiveDefinition {
  if(isDirectiveName(name))
    return DEFINITIONS[name]

  return {
    argument: "optional",
    value: "optional",
  };
}

export function validateDirective(name: string, argument?: string | null, value?: ScriptExtract | null) {
  const definition = resolveDirectiveDefinition(name);

  if(definition.argument == "required" && argument == null)
    return false;

  if(definition.argument == "forbidden" && argument != null)
    return false;

  if(definition.value == "required" && value == null)
    return false;

  if(definition.value == "forbidden" && value != null)
    return false;

  return !(definition.argument == "optional" && definition.value == "optional" && !argument && !value)
}
