import { mergeClass, mergeStyle } from "#internal/attribute";
import type { FormControl } from "#internal/control";
import { formControl, toNumber, trim } from "#internal/control";
import {
  eventButton,
  eventExactly,
  eventHolding,
  isOwnEvent,
  eventKey,
  eventNamedKey,
  preventDefault,
  stopPropagation,
} from "#internal/event";
import { escapeRegExp } from "#internal/regex";
import type {
  ScriptBody,
  ScriptExtract,
  ScriptIteration,
  ScriptNode,
  ScriptSyntax,
  ScriptValue,
  SourceSpan,
  TemplateDirectiveDraft,
  TemplateDirectiveModifiers,
  TemplateForDirective,
  TemplateParameter,
  TemplateStartTag,
  TemplateTag,
  TemplateTagKind,
} from "#parser";
import { ParseError } from "#parser";

// The single source of truth: add a directive here and its token type follows.
export const DIRECTIVE_DEFINITIONS = {
  bind: {
    argument: "optional",
    value: "required",
    modifiers: {},
    attribute: {
      merges: {
        class: mergeClass,
        style: mergeStyle,
      },
      reserved: ["key", "ref"],
    },
  },
  else: {
    argument: "forbidden",
    value: "forbidden",
    modifiers: {},
    group: "selection",
  },
  // `m-for="item in list"` repeats its tag once per item (R7). `:key` tells rows apart, so a row keeps its
  // DOM and state when the list is reordered.
  for: {
    argument: "forbidden",
    value: "required",
    modifiers: {},
    syntax: "iteration",
  },
  elseIf: {
    argument: "forbidden",
    value: "required",
    modifiers: {},
    group: "selection",
  },
  if: {
    argument: "forbidden",
    value: "required",
    modifiers: {},
    group: "selection",
  },
  model: {
    argument: "optional",
    value: "required",
    accepts: ["identifier", "member"],
    modifiers: {
      lazy: { event: "change" },
      number: { transform: toNumber },
      trim: { transform: trim },
    },
    control: formControl,
    hosts: {
      component: { argument: "optional" },
      element: {
        argument: "forbidden",
        tags: [
          "dialog",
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
    modifiers: {
      capture: { option: "capture" },
      once: { option: "once" },
      passive: { option: "passive" },
      prevent: { guard: preventDefault },
      self: { guard: isOwnEvent },
      stop: { guard: stopPropagation },
      // Keys (C8).
      delete: { guard: eventKey("Delete", "Backspace") },
      down: { guard: eventKey("ArrowDown") },
      enter: { guard: eventKey("Enter") },
      esc: { guard: eventKey("Escape") },
      space: { guard: eventKey(" ") },
      tab: { guard: eventKey("Tab") },
      up: { guard: eventKey("ArrowUp") },
      // System keys, and mouse buttons (the arrow keys too, for `.left` and `.right`).
      alt: { guard: eventHolding("alt") },
      ctrl: { guard: eventHolding("ctrl") },
      meta: { guard: eventHolding("meta") },
      shift: { guard: eventHolding("shift") },
      exact: { guard: eventExactly },
      left: { guard: eventButton(0, "ArrowLeft") },
      middle: { guard: eventButton(1, null) },
      right: { guard: eventButton(2, "ArrowRight") },
    },
    anyModifier: eventNamedKey,
    syntax: "body",
    distinct: "modifiers",
    handler: {
      calls: ["arrowFunction", "function", "identifier", "member"],
      event: "$event",
    },
  },
  // `m-slot:name="props"` (or `#name="props"`) on a `<Template>` directly inside a component's tag gives
  // content to that slot; `props` names what the slot passes. On the component's tag itself, it names
  // the default slot's props (C9).
  slot: {
    argument: "optional",
    value: "optional",
    accepts: ["identifier"],
    modifiers: {},
    hosts: {
      artefact: { tags: ["template"] },
      component: { argument: "forbidden" },
    },
  },
} as const satisfies Record<string, DirectiveDefinition>;

export const DIRECTIVE_ALIASES = {
  ":": "bind",
  "@": "on",
  "#": "slot",
} as const satisfies Record<string, DirectiveName>;

export const DIRECTIVE_ALIAS_PATTERN = `(?:${Object
  .keys(DIRECTIVE_ALIASES)
  .map(alias => escapeRegExp(alias))
  .join("|")})`;
// A name or argument: kebab-case or camelCase. It must end where the segment does, or `:viewBox` would
// stop at "view" (the kebab-case alternative) and leave "Box" behind.
export const DIRECTIVE_SEGMENT_PATTERN = String.raw`(?:[a-z$][a-z\d$]*(?:-[a-z\d$]+)*|[A-Za-z$_][\w$]+)(?![\w$-])`;
export const DIRECTIVE_END_PATTERN = String.raw`(?<modifiers>(?:\.[^\s"'\`=/>.]+)*)(?:\s*=\s*(?<quote>["'\`]?))?`;
export const DIRECTIVE_STANDARD_PATTERN = String.raw`^\s+(?:(?<alias>${DIRECTIVE_ALIAS_PATTERN})(?<aliasArgument>${DIRECTIVE_SEGMENT_PATTERN})|m-(?<name>${DIRECTIVE_SEGMENT_PATTERN})(?::(?<argument>${DIRECTIVE_SEGMENT_PATTERN}))?)${DIRECTIVE_END_PATTERN}`;
export const DIRECTIVE_DYNAMIC_PATTERN = String.raw`^\s+(?:(?<alias>${DIRECTIVE_ALIAS_PATTERN})|m-(?<name>${DIRECTIVE_SEGMENT_PATTERN}):)\[`;

// What a criterion lets a slot hold: required → always there, forbidden → always null, optional → either.
// The extract a value slot holds: narrowed to the accepted node types when the definition lists them.
export type DirectiveValue<TDefinition> = TDefinition extends { syntax: "body" }
  ? ScriptExtract<ScriptBody | ScriptNode>
  : (TDefinition extends { syntax: "iteration" }
    ? ScriptExtract<ScriptIteration>
    : (TDefinition extends { accepts: readonly (infer IType)[] }
      ? ScriptExtract<Extract<ScriptNode, { type: IType }>> : ScriptExtract));

export type DirectiveSlot<TCriterion extends DirectiveCriterion, TContent> =
  TCriterion extends "required" ? TContent
    : (TCriterion extends "forbidden" ? null : TContent | null);

export type DirectiveAlias = keyof typeof DIRECTIVE_ALIASES;

export type DirectiveName = keyof typeof DIRECTIVE_DEFINITIONS;

// One token type per built-in directive, worked out from its definition.
// TemplateBuiltinDirective<"if"> has `argument: null` and `value: ScriptExtract`, because DEFINITIONS says so.
export type BuiltinDirective<TName extends DirectiveName = DirectiveName> = {
  [TKey in TName]: SourceSpan & {
    type: "directive";
    name: TKey;
    argument: DirectiveSlot<(typeof DIRECTIVE_DEFINITIONS)[TKey]["argument"], string>;
    dynamic: DirectiveSlot<(typeof DIRECTIVE_DEFINITIONS)[TKey]["argument"], ScriptExtract>;
    value: DirectiveSlot<(typeof DIRECTIVE_DEFINITIONS)[TKey]["value"], DirectiveValue<(typeof DIRECTIVE_DEFINITIONS)[TKey]>>;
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
  // The modifiers allowed, and what each does.
  modifiers: Readonly<Record<string, DirectiveModifier>>;
  // What a modifier the table doesn't list means, if anything (m-on: any key, in kebab-case, C8).
  anyModifier?: (name: string) => DirectiveModifier | null;
  // Where the directive may be used, per tag kind; a kind left out isn't allowed.
  // Left out entirely, the directive works on any tag.
  hosts?: DirectiveHosts;
  // Once set there can only be one assigned directive per group.
  group?: string;
  // The directive binds the plain attribute its argument names (m-bind). Writing that attribute plainly
  // as well repeats it, unless `merges` says how the written value and the bound one combine.
  attribute?: DirectiveAttribute;
  // What else tells two uses on one tag apart, besides the argument. "modifiers": `@keyup.enter` and
  // `@keyup.esc` may share a tag, since their modifiers differ; `@click` twice still can't.
  distinct?: "modifiers";
  // How the value becomes an event handler (m-on).
  handler?: DirectiveHandler;
  // How the directive finds a form control's behaviour for an element (m-model).
  control?: (element: Element) => FormControl | null;
}

// What a modifier does. m-on's are listener options (`.once`) or guards that run before the handler
// (`.prevent`). A modifier with neither only has to be allowed.
export interface DirectiveModifier {
  // Passed to addEventListener as the option of that name.
  option?: "capture" | "once" | "passive";
  // Runs before the handler, in the order the modifiers are written; false stops the handler. It's given
  // the modifiers written, for `.exact`.
  guard?: (event: Event, modifiers: readonly string[]) => boolean;
  // The event a text control listens to instead of `input` (m-model's `.lazy`).
  event?: string;
  // Turns the text a control gives into the model's value, in the order written (m-model's `.trim`).
  transform?: (value: string) => unknown;
}

// A value whose node type is in `calls` names the handler (`@submit="submit"`, `@click="() => open()"`):
// it's called with the event. Anything else runs as a statement (`@click="open = !open"`), with the
// event in scope under the name `event` gives (`$event`).
export interface DirectiveHandler {
  calls: readonly ScriptNode["type"][];
  event: string;
}

export interface DirectiveAttribute {
  merges?: Readonly<Record<string, AttributeMerger>>;
  // Names the framework keeps for itself: never put on an element, passed on or made a prop. `key`
  // identifies an m-for row (R7).
  reserved?: readonly string[];
}

// Puts an attribute every source adds to (`class`, `style`) on one element. It's made once per element;
// the function it returns is given every source's value, in order, whenever one of them changes, and
// changes only what differs from its last call, so what anything else put on the element stays.
export type AttributeMerger = (element: Element & ElementCSSInlineStyle) => (values: readonly unknown[]) => void;

export type DirectiveGroup = {
  [TKey in DirectiveName]: (typeof DIRECTIVE_DEFINITIONS)[TKey] extends { group: infer IGroup extends string } ? IGroup : never
}[DirectiveName];

// The directives in one group: GroupedDirectiveName<"selection"> is "else" | "elseIf" | "if".
export type GroupedDirectiveName<TGroup extends DirectiveGroup> = {
  [TKey in DirectiveName]: (typeof DIRECTIVE_DEFINITIONS)[TKey] extends { group: TGroup } ? TKey : never
}[DirectiveName];

// A host can narrow the directive's argument criterion, and limit the tags it may sit on (by normalised
// name, so `<Template>` and `<template>` are both "template").
export interface DirectiveHost {
  argument?: DirectiveCriterion;
  tags?: readonly string[];
}

export type DirectiveHosts = { readonly [TKind in TemplateTagKind]?: DirectiveHost };

export type DirectiveCriterion = "forbidden" | "optional" | "required";

// Only a "body" directive may hold a body; an expression must be one of the accepted types.
export function directiveValueFits(definition: DirectiveDefinition, value: ScriptExtract<ScriptValue> | null) {
  if(!value)
    return true;

  if(value.node.type == "body")
    return definition.syntax == "body";

  if(value.node.type == "iteration")
    return definition.syntax == "iteration";

  return !definition.accepts || definition.accepts.includes(value.node.type);
}

export function directiveSlotFits(criterion: DirectiveCriterion, slot: unknown) {
  switch(criterion) {
    case "required":
      return slot != null;
    case "forbidden":
      return slot == null;
    case "optional":
      return true;
  }
}

// Checks a directive against the tag it sits on. Lexing can't do this: a directive is read on its own,
// so the stage calls it once the whole tag is known.
export function assertDirectiveHost(directive: BuiltinDirective, startTag: TemplateStartTag) {
  const definition: DirectiveDefinition = DIRECTIVE_DEFINITIONS[directive.name];

  if(!definition.hosts)
    return;

  const host = definition.hosts[startTag.kind];

  if(!host || (host.tags && !host.tags.includes(startTag.name)))
    throw new ParseError(`${directiveLabel(directive.name)} isn't supported on <${startTag.tagName}>`, parameterStart(directive));

  if(host.argument && !directiveSlotFits(host.argument, directive.argument ?? directive.dynamic))
    throw new ParseError(`${directiveLabel(directive.name)} ${host.argument == "forbidden" ? "can't take" : "needs"} an argument on <${startTag.tagName}>`, parameterStart(directive));
}

// How a directive combines an attribute's written and bound values, if it does. Own keys only, so an
// attribute called "constructor" doesn't find Object.prototype's.
export function attributeMerger(definition: DirectiveDefinition, argument: string) {
  const merges = definition.attribute?.merges;

  return merges && Object.hasOwn(merges, argument)
    ? (merges[argument] ?? null) : null;
}

// Whether an attribute name is one the framework keeps for itself (`key`, `ref`): never put on an element,
// passed on to a component's root or made a prop.
// Where a parameter's name starts, for its mistakes to point at: its span takes in the space before it.
export function parameterStart(parameter: SourceSpan) {
  return parameter.start + Math.max(0, parameter.source.search(/\S/));
}

export function isReservedAttribute(name: string) {
  const { attribute }: DirectiveDefinition = DIRECTIVE_DEFINITIONS.bind;

  return attribute?.reserved?.includes(name) ?? false;
}

// Rules across a tag's parameters, checked once the whole tag is known:
// - one directive per group (m-if, m-else-if and m-else are all "selection");
// - nothing twice: the same directive with the same argument, the same plain attribute, or a plain
//   attribute together with the directive that binds it (`title="a" :title="b"`). An attribute the
//   directive merges (`class="a" :class="b"`) is the exception, and so are different modifiers on a
//   directive whose definition counts them (`@keyup.enter` and `@keyup.esc`).
// A dynamic argument (`:[name]`) doesn't count as a repeat: it only applies when nothing else on the tag
// sets that name.
export function assertTagParameters(parameters: readonly TemplateParameter[]) {
  const groups = new Map<string, BuiltinDirective>();
  const seen = new Map<string, TemplateParameter>();

  for(const parameter of parameters) {
    if(parameter.type == "directive" && !parameter.isCustom) {
      const { group }: DirectiveDefinition = DIRECTIVE_DEFINITIONS[parameter.name];
      const other = group == null ? null : groups.get(group);

      if(other)
        throw new ParseError(`${directiveLabel(parameter.name)} can't share a tag with ${directiveLabel(other.name)}`, parameterStart(parameter));

      if(group != null)
        groups.set(group, parameter);
    }

    // A dynamic argument is a fallback, so it never counts as a repeat.
    if(parameter.type == "directive" && parameter.dynamic)
      continue;

    const key = repeatKey(parameter);
    const other = seen.get(key);

    if(other)
      throw new ParseError(`${parameterLabel(parameter)} repeats ${parameterLabel(other)} earlier on the same tag`, parameterStart(parameter));

    seen.set(key, parameter);
  }
}

// What a parameter sets, for spotting repeats. A plain attribute and a directive that binds that
// attribute set the same thing, unless the directive merges it.
function repeatKey(parameter: TemplateParameter) {
  if(parameter.type == "attribute")
    return `attribute:${parameter.key}`;

  const definition: DirectiveDefinition | null = parameter.isCustom ? null : DIRECTIVE_DEFINITIONS[parameter.name];
  const { argument } = parameter;

  if(definition?.attribute && argument != null && !attributeMerger(definition, argument))
    return `attribute:${argument}`;

  // Sorted, so `.prevent.stop` and `.stop.prevent` are the same use.
  const modifiers = definition?.distinct == "modifiers"
    ? Object.keys(parameter.modifiers).sort().map(modifier => `.${modifier}`).join("")
    : "";

  return `${parameter.name}:${argument ?? ""}${modifiers}`;
}

function parameterLabel(parameter: TemplateParameter) {
  return parameter.type == "attribute"
    ? `"${parameter.key}"`
    : directiveLabel(parameter.name, parameter.argument);
}

// Checks a draft against its directive's definition. The return type tells TypeScript
// that a draft which passes *is* that directive's token, so no per-directive code is needed.
export function conformsToDirective<TName extends DirectiveName>(name: TName, draft: TemplateDirectiveDraft): draft is BuiltinDirective<TName> {
  const definition: DirectiveDefinition = DIRECTIVE_DEFINITIONS[name];
  // A dynamic argument (`:[name]`) counts as an argument.
  const argument = draft.argument ?? draft.dynamic;
  const empty = argument == null && draft.value == null;

  return draft.name == name
    && directiveSlotFits(definition.argument, argument)
    && directiveSlotFits(definition.value, draft.value)
    && directiveValueFits(definition, draft.value)
    && !(definition.argument == "optional" && definition.value == "optional" && empty)
    && (!definition.modifiers
      || Object
        .keys(draft.modifiers)
        .every(modifier => Object.hasOwn(definition.modifiers, modifier) || definition.anyModifier?.(modifier) != null));
}

export function directiveDynamicRegex() {
  return new RegExp(DIRECTIVE_DYNAMIC_PATTERN);
}

export function directiveEndRegex() {
  return new RegExp(DIRECTIVE_END_PATTERN);
}

export function directiveStandardRegex() {
  return new RegExp(DIRECTIVE_STANDARD_PATTERN);
}

// How a directive's value is parsed. Custom directives take an expression.
export function directiveSyntax(name: string): ScriptSyntax {
  if(!isDirectiveName(name))
    return "expression";

  const definition: DirectiveDefinition = DIRECTIVE_DEFINITIONS[name];

  return definition.syntax ?? "expression";
}

// Whether a parameter is one of a group's directives: m-if, m-else-if and m-else for "selection".
export function isGroupedDirective<TGroup extends DirectiveGroup>(parameter: TemplateParameter, group: TGroup): parameter is BuiltinDirective<GroupedDirectiveName<TGroup>> {
  if(parameter.type != "directive" || parameter.isCustom)
    return false;

  const definition: DirectiveDefinition = DIRECTIVE_DEFINITIONS[parameter.name];

  return definition.group == group;
}

export function isDirectiveAlias(alias: string): alias is DirectiveAlias {
  return Object.hasOwn(DIRECTIVE_ALIASES, alias);
}

export function isDirectiveName(name: string): name is DirectiveName {
  return Object.hasOwn(DIRECTIVE_DEFINITIONS, name);
}

// A directive as it's written, for messages: "elseIf" is m-else-if.
export function directiveLabel(name: string, argument: string | null = null) {
  const label = `m-${name.replace(/[A-Z]/g, letter => `-${letter.toLowerCase()}`)}`;

  return argument == null ? label : `${label}:${argument}`;
}

export function normaliseDirectiveSegment(segment: string) {
  if(/^[a-z$][a-z\d$]*(?:-[a-z\d$]+)*$/.test(segment))
    return segment.replace(/-(\w)/g, (_, $1) => $1.toUpperCase());

  return segment;
}

export function resolveDirectiveAlias(alias: string): DirectiveName {
  if(!isDirectiveAlias(alias))
    throw new Error(`Unknown directive alias: ${alias}`);

  return DIRECTIVE_ALIASES[alias];
}

// The m-for directive and the `:key` expression (or a plain `key` attribute) on a tag.
export function forParts(node: TemplateTag) {
  let directive: TemplateForDirective | null = null;
  let key: ScriptNode | string | null = null;

  for(const parameter of node.parameters) {
    if(parameter.type == "attribute" && parameter.key == "key")
      key = parameter.value ?? "";
    else if(isForDirective(parameter))
      directive = parameter;
    else if(parameter.type == "directive" && !parameter.isCustom && parameter.name == "bind" && parameter.argument == "key")
      key = parameter.value.node;
  }

  if(!directive)
    throw new Error(`<${node.startTag.tagName}> at ${node.start} has no m-for.`);

  return { directive, key };
}

// A tag's bound `:key`, outside m-for (C19): a change rebuilds the tag. A plain `key="…"` never changes,
// so it needs nothing.
export function boundKey(node: TemplateTag): ScriptNode | null {
  for(const parameter of node.parameters) {
    if(parameter.type == "directive" && !parameter.isCustom && parameter.name == "bind" && parameter.argument == "key")
      return parameter.value.node;
  }

  return null;
}

// Whether a parameter is m-for.
export function isForDirective(parameter: TemplateParameter): parameter is TemplateForDirective {
  return parameter.type == "directive" && !parameter.isCustom && parameter.name == "for";
}

// Whether a tag carries m-for.
export function hasForDirective(node: TemplateTag) {
  return node.parameters.some(isForDirective);
}

// The m-if, m-else-if or m-else on a tag, if any. cap() already made sure there's at most one.
export function branchDirective(tag: TemplateTag) {
  return tag.parameters.find(parameter => isGroupedDirective(parameter, "selection")) ?? null;
}
