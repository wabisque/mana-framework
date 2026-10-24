// The tags HTML treats as void: they have no closing tag and no children.
export const VOID_HTML_TAGS = new Set([
  "area",
  "base",
  "br",
  "col",
  "embed",
  "hr",
  "img",
  "input",
  "link",
  "meta",
  "source",
  "track",
  "wbr",
  "param",
  "keygen",
  "frame",
]);

// Attributes whose presence is the value: a button is disabled or it isn't. `false`, null and undefined
// remove them; anything else adds them, empty.
export const BOOLEAN_ATTRIBUTES: ReadonlySet<string> = new Set([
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
export const LIVE_PROPERTIES: ReadonlySet<string> = new Set([
  "checked",
  "indeterminate",
  "muted",
  "selected",
  "value",
]);

// Puts a bound value on an element, as Vue 3 does:
// - live state (`value`, `checked`, …) goes to the property;
// - null and undefined remove the attribute;
// - a boolean attribute is present or absent;
// - anything else becomes text, so `:aria-busy="false"` gives aria-busy="false", which ARIA expects.
export function applyAttribute(element: Element, name: string, value: unknown) {
  if(LIVE_PROPERTIES.has(name) && name in element) {
    Reflect.set(
      element,
      name,
      name == "value"
        ? (value == null ? "" : String(value))
        : Boolean(value)
    );

    return;
  }

  if(value == null || (BOOLEAN_ATTRIBUTES.has(name) && value === false)) {
    element.removeAttribute(name);

    return;
  }

  element.setAttribute(name, BOOLEAN_ATTRIBUTES.has(name) ? "" : String(value));
}

// `class="…"` and `:class` together: the written classes, then the bound ones.
export function mergeClass(written: string, bound: unknown) {
  return [normaliseClass(written), normaliseClass(bound)]
    .filter(Boolean)
    .join(" ") || null;
}

// `style="…"` and `:style` together: the written declarations, then the bound ones, which win where
// both set the same property.
export function mergeStyle(written: string, bound: unknown) {
  return [normaliseStyle(written), normaliseStyle(bound)]
    .filter(Boolean)
    .join("; ") || null;
}

// What `:class` accepts, as one class string: a string as it is, an array item by item, and an object
// by the keys whose values are truthy (`{ pw: isPassword }`).
export function normaliseClass(value: unknown): string {
  if(typeof value == "string")
    return value.trim();

  if(Array.isArray(value))
    return value
      .map((item: unknown) => normaliseClass(item))
      .filter(Boolean)
      .join(" ");

  if(typeof value == "object" && value != null)
    return Object
      .entries(value)
      .filter(([, enabled]) => enabled)
      .map(([name]) => name)
      .join(" ");

  return "";
}

// What `:style` accepts, as one declaration list: a string as it is (without a trailing `;`), an array
// item by item, and an object by its properties. camelCase names become kebab-case (`fontSize` is
// `font-size`), custom properties (`--gap`) stay as written, and null, undefined, false and "" are left out.
export function normaliseStyle(value: unknown): string {
  if(typeof value == "string")
    return value.trim().replace(/;\s*$/, "");

  if(Array.isArray(value))
    return value
      .map((item: unknown) => normaliseStyle(item))
      .filter(Boolean)
      .join("; ");

  if(typeof value == "object" && value != null)
    return Object
      .entries(value)
      .filter(([, setting]) => setting != null && setting !== false && setting !== "")
      .map(([property, setting]) => `${property.startsWith("--") ? property : property.replace(/[A-Z]/g, letter => `-${letter.toLowerCase()}`)}: ${String(setting)}`)
      .join("; ");

  return "";
}

export function isHTMLTag(name: string) {
  return /^[a-z][a-z\d]*$/.test(name)
    && !(document.createElement(name) instanceof HTMLUnknownElement);
}

export function isVoidHTMLTag(name: string) {
  return VOID_HTML_TAGS.has(name);
}

export function normaliseTag(name: string) {
  if(/^[a-z][a-z\d]*(-[a-z\d]+)*$/.test(name))
    name = name.replace(/(?:^|-)([a-z\d])/g, (_, $1) => $1.toUpperCase());

  if(/^[A-Z][A-Za-z\d]*$/.test(name))
    return name.replace(/(?<=[A-Za-z\d])[A-Z]/g, "-$&").toLowerCase();

  return name.toLowerCase();
}
