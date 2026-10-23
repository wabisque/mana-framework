import type {
  ScriptExtract,
  SourceSpan,
  TemplateDirectiveDraft,
  TemplateDirectiveModifiers,
} from "#parser";

// The single source of truth: add a directive here and its token type follows.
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
  on: {
    argument: "optional",
    value: "optional",
    modifiers: [
      "capture",
      "once",
      "passive",
      "prevent",
      "self",
      "stop",
    ],
  },
} as const satisfies Record<string, DirectiveDefinition>;

const ALIASES = {
  ":": "bind",
  "@": "on",
} as const satisfies Record<string, DirectiveName>;

const ALIAS_PATTERN = `(?:${Object
  .keys(ALIASES)
  .map(alias => RegExp.escape(alias))
  .join("|")})`;
const SEGMENT_PATTERN = String.raw`(?:[a-z$][a-z\d$]*(?:-[a-z\d$]+)*|[A-Za-z$_][\w$]+)`;
const END_PATTERN = String.raw`(?<modifiers>(?:\.[^\s"'\`=/>.]+)*)(?:\s*=\s*(?<quote>["'\`]?))?`;
const STANDARD_PATTERN = String.raw`^\s+(?:(?<alias>${ALIAS_PATTERN})(?<argument>${SEGMENT_PATTERN})|m-(?<name>${SEGMENT_PATTERN})(?::(?<argument>${SEGMENT_PATTERN}))?)${END_PATTERN}`;
const DYNAMIC_PATTERN = String.raw`^\s+(?:(?<alias>${ALIAS_PATTERN})|m-(?<name>${SEGMENT_PATTERN}):)\[`;

export type DirectiveAlias = keyof typeof ALIASES;

export type DirectiveName = keyof typeof DEFINITIONS;

// One token type per built-in directive, worked out from its definition.
// TemplateBuiltinDirective<"if"> has `argument: null` and `value: ScriptExtract`, because DEFINITIONS says so.
export type BuiltinDirective<TName extends DirectiveName = DirectiveName> = {
  [TKey in TName]: SourceSpan & {
    type: "directive";
    name: TKey;
    argument: DirectiveSlot<(typeof DEFINITIONS)[TKey]["argument"], string>;
    value: DirectiveSlot<(typeof DEFINITIONS)[TKey]["value"], ScriptExtract>;
    modifiers: TemplateDirectiveModifiers;
    isCustom: false;
  }
}[TName];

export interface DirectiveDefinition {
  argument: DirectiveCriterion;
  value: DirectiveCriterion;
  modifiers: readonly string[];
}

export type DirectiveCriterion = "forbidden" | "optional" | "required";

// What a criterion lets a slot hold: required → always there, forbidden → always null, optional → either.
type DirectiveSlot<TCriterion extends DirectiveCriterion, TContent> =
  TCriterion extends "required" ? TContent
  : TCriterion extends "forbidden" ? null
  : TContent | null;

// Checks a draft against its directive's definition. The return type tells TypeScript
// that a draft which passes *is* that directive's token, so no per-directive code is needed.
export function conformsToDirective<TName extends DirectiveName>(name: TName, draft: TemplateDirectiveDraft): draft is BuiltinDirective<TName> {
  const definition: DirectiveDefinition = DEFINITIONS[name];
  const empty = draft.argument == null && draft.value == null;

  return draft.name == name
    && fits(definition.argument, draft.argument)
    && fits(definition.value, draft.value)
    && !(definition.argument == "optional" && definition.value == "optional" && empty)
    && (!definition.modifiers
      || Object
        .keys(draft.modifiers)
        .every(modifier => definition.modifiers.includes(modifier)));
}

export function directiveDynamicRegex() {
  return new RegExp(DYNAMIC_PATTERN);
}

export function directiveEndRegex() {
  return new RegExp(END_PATTERN);
}

export function directiveStandardRegex() {
  return new RegExp(STANDARD_PATTERN);
}

export function isDirectiveAlias(alias: string): alias is DirectiveAlias {
  return Object.hasOwn(ALIASES, alias);
}

export function isDirectiveName(name: string): name is DirectiveName {
  return Object.hasOwn(DEFINITIONS, name);
}

export function resolveDirectiveAlias(alias: string): DirectiveName {
  if(!isDirectiveAlias(alias))
    throw new Error(`Unknown directive alias: ${alias}`);

  return ALIASES[alias];
}

function fits(criterion: DirectiveCriterion, slot: unknown) {
  switch(criterion) {
    case "required":
      return slot != null;
    case "forbidden":
      return slot == null;
    case "optional":
      return true;
  }
}
