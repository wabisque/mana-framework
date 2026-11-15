import type {
  TemplateArtefact,
  TemplateAttribute,
  TemplateBindDirective,
  TemplateParameter,
} from "@mana-js/parser";
import { isMember, setOf, unreachable } from "@mana-js/shared";
import type { RenderScope } from "#renderer";
import { Evaluator } from "#renderer";

// One inline style declaration, as the browser reads it: its value and its priority ("important" or "").
export type StyleDeclaration = {
  priority: string;
  value: string;
};

// Attributes whose presence is the value: a button is disabled or it isn't. `false`, null and undefined
// remove them; anything else adds them, empty.
export const BOOLEAN_ATTRIBUTES = setOf([
  "allowfullscreen",
  "async",
  "autofocus",
  "autoplay",
  "checked",
  "controls",
  "default",
  "defer",
  "disabled",
  "hidden",
  "inert",
  "ismap",
  "itemscope",
  "loop",
  "multiple",
  "muted",
  "nomodule",
  "novalidate",
  "open",
  "playsinline",
  "readonly",
  "required",
  "reversed",
  "selected",
]);

// State an element keeps in properties rather than attributes. Once someone types in a field, its
// `value` attribute no longer says what's in it, so these are set as properties.
export const LIVE_PROPERTIES = setOf([
  "checked",
  "indeterminate",
  "muted",
  "selected",
  "value",
]);

// The style no element wears that normaliseStyle() reads CSS through, made on first use.
let scratch: CSSStyleDeclaration | null = null;

// Puts a bound value on an element, as Vue 3 does:
// - live state (`value`, `checked`, …) goes to the property;
// - null and undefined remove the attribute;
// - a boolean attribute is present or absent;
// - anything else becomes text, so `:aria-busy="false"` gives aria-busy="false", which ARIA expects.
export function applyAttribute(element: Element, name: string, value: unknown) {
  if(isMember(LIVE_PROPERTIES, name) && name in element) {
    switch(name) {
      case "value":
        value = value == null ? "" : String(value);
        break;
      case "checked":
      case "indeterminate":
      case "muted":
      case "selected":
        value = Boolean(value);
        break;
      default:
        return unreachable(name);
    }

    return void Reflect.set(element, name, value);
  }

  const flagged = isMember(BOOLEAN_ATTRIBUTES, name);

  if(value == null || (flagged && value === false)) {
    element.removeAttribute(name);

    return;
  }

  element.setAttribute(name, flagged ? "" : String(value));
}

// `class="…"` and `:class` together, on one element. The function it returns is given every source's
// value, in order (the written classes, then the bound ones), and adds or removes only the classes that
// changed since its last call, through `classList`. So classes anything else puts on the element stay,
// and a class that's written stays when a binding turns it off (`class="a" :class="{ a: false }"`).
export function mergeClass(element: Element) {
  let applied: ReadonlySet<string> = new Set();

  return (values: readonly unknown[]) => {
    const next = new Set(values.flatMap(value => normaliseClass(value)));

    element.classList.remove(...[...applied].filter(name => !next.has(name)));
    element.classList.add(...[...next].filter(name => !applied.has(name)));
    applied = next;

    if(!element.classList.length)
      element.removeAttribute("class");
  };
}

// `style="…"` and `:style` together, on one element. The function it returns is given every source's
// value, in order, so a later one wins where two set the same property, and sets or removes only the
// declarations that changed since its last call, through `style.setProperty()`. So styles anything else
// puts on the element stay, and a written declaration comes back when a binding stops setting it.
export function mergeStyle(element: Element & ElementCSSInlineStyle) {
  let applied: ReadonlyMap<string, StyleDeclaration> = new Map();

  return (values: readonly unknown[]) => {
    const next = new Map(values.flatMap(value => [...normaliseStyle(value)]));

    for(const property of applied.keys()) {
      if(!next.has(property))
        element.style.removeProperty(property);
    }

    for(const [property, { priority, value }] of next) {
      const previous = applied.get(property);

      if(previous?.value !== value || previous.priority !== priority)
        element.style.setProperty(property, value, priority);
    }

    applied = next;

    if(!element.style.length)
      element.removeAttribute("style");
  };
}

// What `:class` accepts, as class names: a string split at its spaces, an array item by item, and an
// object by the keys whose values are truthy (`{ pw: isPassword }`).
export function normaliseClass(value: unknown): string[] {
  if(typeof value == "string")
    return value.split(/\s+/).filter(Boolean);

  if(Array.isArray(value))
    return value.flatMap((item: unknown) => normaliseClass(item));

  if(typeof value == "object" && value != null) {
    return Object
      .entries(value)
      .filter(([, enabled]) => enabled)
      .flatMap(([name]) => normaliseClass(name));
  }

  return [];
}

// What `:style` accepts, as the declarations it makes: a string as CSS text, an array item by item (a
// later item wins), and an object by its properties. In an object, camelCase names become kebab-case
// (`fontSize` is `font-size`), custom properties (`--gap`) stay as written, a value may end in
// `!important`, and null, undefined, false and "" are left out.
// The browser reads the CSS, so a shorthand comes back as the properties it sets (`margin` as
// `margin-top`, …) and a value it doesn't accept is dropped, as it would be on the element.
export function normaliseStyle(value: unknown): ReadonlyMap<string, StyleDeclaration> {
  if(Array.isArray(value))
    return new Map(value.flatMap((item: unknown) => [...normaliseStyle(item)]));

  const style = scratch ??= document.createElement("div").style;
  const declarations = new Map<string, StyleDeclaration>();

  style.cssText = typeof value == "string" ? value : "";

  if(typeof value == "object" && value != null) {
    for(const [property, setting] of Object.entries(value)) {
      if(setting == null || setting === false || setting === "")
        continue;

      const text = String(setting).trim();
      const important = /\s*!important$/i;

      style.setProperty(styleProperty(property), text.replace(important, ""), important.test(text) ? "important" : "");
    }
  }

  for(let index = 0; index < style.length; index++) {
    const property = style.item(index);

    declarations.set(property, { priority: style.getPropertyPriority(property), value: style.getPropertyValue(property) });
  }

  return declarations;
}

// A style property as CSS names it: `fontSize` is `font-size`; kebab-case names and custom properties
// (`--gap`) stay as written.
function styleProperty(name: string) {
  return name.startsWith("--")
    ? name
    : name.replace(/[A-Z]/g, letter => `-${letter.toLowerCase()}`);
}

// Whether a parameter sets the attribute `name` on an artefact, written (`to="body"`) or bound
// (`:to="target"`): how `<Component :is>`, `<Teleport>` and `<KeepAlive>` read their own attributes.
export function isAttributeParameter(parameter: TemplateParameter, name: string): parameter is TemplateAttribute | TemplateBindDirective {
  return parameter.type == "attribute"
    ? parameter.key == name
    : !parameter.isCustom && parameter.name == "bind" && parameter.argument == name;
}

// The parameter on an artefact that sets `name`, written or bound, if any.
export function findAttributeParameter(node: TemplateArtefact, name: string) {
  return node.parameters.find((parameter): parameter is TemplateAttribute | TemplateBindDirective => isAttributeParameter(parameter, name));
}

// What such a parameter gives: the text written, or the bound expression's value, evaluated where the
// artefact was written. A missing one gives undefined.
export function readAttributeParameter(parameter: TemplateAttribute | TemplateBindDirective | undefined, scope: RenderScope) {
  if(!parameter)
    return undefined;

  return parameter.type == "attribute"
    ? parameter.value ?? ""
    : Evaluator.attempt(parameter.value.node, scope.environment, parameter.source.trim());
}
