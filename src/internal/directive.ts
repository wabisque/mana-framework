import type {
  ScriptBody,
  ScriptExtract,
  ScriptNode,
  ScriptSyntax,
  SourceSpan,
  TemplateDirectiveDraft,
  TemplateDirectiveModifiers,
  TemplateStartTag,
  TemplateTagKind,
} from "#parser";

// The single source of truth: add a directive here and its token type follows.
export const DEFINITIONS = {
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
  model: {
    argument: "optional",
    value: "required",
    accepts: ["identifier", "member"],
    modifiers: [],
    hosts: {
      component: { argument: "optional" },
      element: {
        argument: "forbidden",
        tags: [
          "input",
          "select",
          "textarea",
        ],
      },
    },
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
    syntax: "body",
  },
} as const satisfies Record<string, DirectiveDefinition>;

export const ALIASES = {
  ":": "bind",
  "@": "on",
} as const satisfies Record<string, DirectiveName>;

export const ALIAS_PATTERN = `(?:${Object
  .keys(ALIASES)
  .map(alias => RegExp.escape(alias))
  .join("|")})`;
export const SEGMENT_PATTERN = String.raw`(?:[a-z$][a-z\d$]*(?:-[a-z\d$]+)*|[A-Za-z$_][\w$]+)`;
export const END_PATTERN = String.raw`(?<modifiers>(?:\.[^\s"'\`=/>.]+)*)(?:\s*=\s*(?<quote>["'\`]?))?`;
export const STANDARD_PATTERN = String.raw`^\s+(?:(?<alias>${ALIAS_PATTERN})(?<argument>${SEGMENT_PATTERN})|m-(?<name>${SEGMENT_PATTERN})(?::(?<argument>${SEGMENT_PATTERN}))?)${END_PATTERN}`;
export const DYNAMIC_PATTERN = String.raw`^\s+(?:(?<alias>${ALIAS_PATTERN})|m-(?<name>${SEGMENT_PATTERN}):)\[`;

// What a criterion lets a slot hold: required → always there, forbidden → always null, optional → either.
// The extract a value slot holds: narrowed to the accepted node types when the definition lists them.
export type DirectiveValue<TDefinition> = TDefinition extends { syntax: "body" }
  ? ScriptExtract<ScriptBody | ScriptNode>
  : TDefinition extends { accepts: readonly (infer TType)[] }
    ? ScriptExtract<Extract<ScriptNode, { type: TType }>>
    : ScriptExtract;

export type DirectiveSlot<TCriterion extends DirectiveCriterion, TContent> =
  TCriterion extends "required" ? TContent
  : TCriterion extends "forbidden" ? null
  : TContent | null;

// Only a "body" directive may hold a body; an expression must be one of the accepted types.
export function fitsValue(definition: DirectiveDefinition, value: ScriptExtract<ScriptBody | ScriptNode> | null) {
  if(!value)
    return true;

  if(value.node.type == "body")
    return definition.syntax == "body";

  return !definition.accepts || definition.accepts.includes(value.node.type);
}

export function fits(criterion: DirectiveCriterion, slot: unknown) {
  switch(criterion) {
    case "required":
      return slot != null;
    case "forbidden":
      return slot == null;
    case "optional":
      return true;
  }
}

export type DirectiveAlias = keyof typeof ALIASES;

export type DirectiveName = keyof typeof DEFINITIONS;

// One token type per built-in directive, worked out from its definition.
// TemplateBuiltinDirective<"if"> has `argument: null` and `value: ScriptExtract`, because DEFINITIONS says so.
export type BuiltinDirective<TName extends DirectiveName = DirectiveName> = {
  [TKey in TName]: SourceSpan & {
    type: "directive";
    name: TKey;
    argument: DirectiveSlot<(typeof DEFINITIONS)[TKey]["argument"], string>;
    value: DirectiveSlot<(typeof DEFINITIONS)[TKey]["value"], DirectiveValue<(typeof DEFINITIONS)[TKey]>>;
    modifiers: TemplateDirectiveModifiers;
    isCustom: false;
  }
}[TName];

export interface DirectiveDefinition {
  argument: DirectiveCriterion;
  value: DirectiveCriterion;
  // The script node types the value may be. Left out, any expression is accepted.
  accepts?: readonly ScriptNode["type"][];
  // How the value is parsed. Left out, it's one expression; "body" also allows function-body
  // statements when the value isn't a single expression.
  syntax?: ScriptSyntax;
  modifiers: readonly string[];
  // Where the directive may be used, per tag kind; a kind left out isn't allowed.
  // Left out entirely, the directive works on any tag.
  hosts?: DirectiveHosts;
}

// A host can narrow the directive's argument criterion, and (for elements) limit the tags.
export interface DirectiveHost {
  argument?: DirectiveCriterion;
  tags?: readonly string[];
}

export type DirectiveHosts = { readonly [TKind in TemplateTagKind]?: DirectiveHost };

export type DirectiveCriterion = "forbidden" | "optional" | "required";

// Checks a draft against its directive's definition. The return type tells TypeScript
// that a draft which passes *is* that directive's token, so no per-directive code is needed.
export function conformsToDirective<TName extends DirectiveName>(name: TName, draft: TemplateDirectiveDraft): draft is BuiltinDirective<TName> {
  const definition: DirectiveDefinition = DEFINITIONS[name];
  const empty = draft.argument == null && draft.value == null;

  return draft.name == name
    && fits(definition.argument, draft.argument)
    && fits(definition.value, draft.value)
    && fitsValue(definition, draft.value)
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

// Checks a directive against the tag it sits on. Lexing can't do this: a directive is read on its own,
// so the stage calls it once the whole tag is known.
export function assertDirectiveHost(directive: BuiltinDirective, startTag: TemplateStartTag) {
  const definition: DirectiveDefinition = DEFINITIONS[directive.name];

  if(!definition.hosts)
    return;

  const host = definition.hosts[startTag.kind];

  if(!host || (host.tags && !host.tags.includes(startTag.tagName)))
    throw new Error(`m-${directive.name} isn't supported on <${startTag.tagName}> (at ${directive.start}).`);

  if(host.argument && !fits(host.argument, directive.argument))
    throw new Error(`m-${directive.name} ${host.argument == "forbidden" ? "can't take" : "needs"} an argument on <${startTag.tagName}> (at ${directive.start}).`);
}

// How a directive's value is parsed. Custom directives take an expression.
export function directiveSyntax(name: string): ScriptSyntax {
  if(!isDirectiveName(name))
    return "expression";

  const definition: DirectiveDefinition = DEFINITIONS[name];

  return definition.syntax ?? "expression";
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
