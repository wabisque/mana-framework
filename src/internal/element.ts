import { isMember, setOf } from "#internal/shared";

// The tags HTML defines that browsers know (C1, revised 2026-11-10): today's, and the obsolete ones they
// still give an element of their own (`center`, `marquee`, `tt`), as Chromium 153 does — not its own
// `fencedframe` or `geolocation`, which aren't HTML's. A list, not the browser's answer, so the compiler,
// with no DOM, decides as the browser does (F2). A tag missing from it, a new one, still renders as an
// element: an unregistered lowercase tag falls back to one.
export const HTML_TAGS = setOf([
  "a",
  "abbr",
  "acronym",
  "address",
  "area",
  "article",
  "aside",
  "audio",
  "b",
  "base",
  "basefont",
  "bdi",
  "bdo",
  "big",
  "blockquote",
  "body",
  "br",
  "button",
  "canvas",
  "caption",
  "center",
  "cite",
  "code",
  "col",
  "colgroup",
  "data",
  "datalist",
  "dd",
  "del",
  "details",
  "dfn",
  "dialog",
  "dir",
  "div",
  "dl",
  "dt",
  "em",
  "embed",
  "fieldset",
  "figcaption",
  "figure",
  "font",
  "footer",
  "form",
  "frame",
  "frameset",
  "h1",
  "h2",
  "h3",
  "h4",
  "h5",
  "h6",
  "head",
  "header",
  "hgroup",
  "hr",
  "html",
  "i",
  "iframe",
  "img",
  "input",
  "ins",
  "kbd",
  "label",
  "legend",
  "li",
  "link",
  "listing",
  "main",
  "map",
  "mark",
  "marquee",
  "menu",
  "meta",
  "meter",
  "nav",
  "nobr",
  "noembed",
  "noframes",
  "noscript",
  "object",
  "ol",
  "optgroup",
  "option",
  "output",
  "p",
  "param",
  "picture",
  "plaintext",
  "pre",
  "progress",
  "q",
  "rb",
  "rp",
  "rt",
  "rtc",
  "ruby",
  "s",
  "samp",
  "script",
  "search",
  "section",
  "select",
  "selectedcontent",
  "slot",
  "small",
  "source",
  "span",
  "strike",
  "strong",
  "style",
  "sub",
  "summary",
  "sup",
  "table",
  "tbody",
  "td",
  "template",
  "textarea",
  "tfoot",
  "th",
  "thead",
  "time",
  "title",
  "tr",
  "track",
  "tt",
  "u",
  "ul",
  "var",
  "video",
  "wbr",
  "xmp",
]);

// The tags HTML treats as void: they have no closing tag and no children.
export const VOID_HTML_TAGS = setOf([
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

// The built-in components (artefacts), by normalised name: `<Component>` (renders whichever component its
// `is` names), `<Template>` (a group of nodes with no element of its own), `<Slot>` (where a component
// shows the content its tag was given, C9), `<Teleport>` (renders its children elsewhere, C7) and
// `<KeepAlive>` (keeps the pages a `<Component :is>` inside it leaves, C14).
export const ARTEFACT_TAGS = setOf([
  "component",
  "keep-alive",
  "slot",
  "teleport",
  "template",
]);

export const SVG_NAMESPACE = "http://www.w3.org/2000/svg";

// The SVG elements (SVG 2, with the filter, gradient and animation ones), as written: their case matters.
// A few share a name with an HTML element (`a`, `script`, `style`, `title`); inside an `<svg>` they're
// the SVG ones.
export const SVG_TAGS = setOf([
  "a",
  "animate",
  "animateMotion",
  "animateTransform",
  "circle",
  "clipPath",
  "defs",
  "desc",
  "ellipse",
  "feBlend",
  "feColorMatrix",
  "feComponentTransfer",
  "feComposite",
  "feConvolveMatrix",
  "feDiffuseLighting",
  "feDisplacementMap",
  "feDistantLight",
  "feDropShadow",
  "feFlood",
  "feFuncA",
  "feFuncB",
  "feFuncG",
  "feFuncR",
  "feGaussianBlur",
  "feImage",
  "feMerge",
  "feMergeNode",
  "feMorphology",
  "feOffset",
  "fePointLight",
  "feSpecularLighting",
  "feSpotLight",
  "feTile",
  "feTurbulence",
  "filter",
  "foreignObject",
  "g",
  "image",
  "line",
  "linearGradient",
  "marker",
  "mask",
  "metadata",
  "mpath",
  "path",
  "pattern",
  "polygon",
  "polyline",
  "radialGradient",
  "rect",
  "script",
  "set",
  "stop",
  "style",
  "svg",
  "switch",
  "symbol",
  "text",
  "textPath",
  "title",
  "tspan",
  "use",
  "view",
]);

// Artefacts are written like components, in PascalCase (`<Slot>`) or kebab-case (`<slot>`), and they're
// looked up first: before native elements, so `<template>` and `<slot>` are always artefacts, and before
// components, so none can be registered under their names.
export function isArtefactTag(tag: string) {
  return isMember(ARTEFACT_TAGS, normaliseTag(tag));
}

// Whether the page has defined a custom element by this name (`customElements.define("my-widget", …)`), so
// a tag of that name is meant as it is. Custom element names are lowercase; any other name isn't one.
export function isDefinedCustomElement(tag: string) {
  return typeof customElements != "undefined" && customElements.get(tag.toLowerCase()) !== undefined;
}

export function isHTMLTag(name: string) {
  return isMember(HTML_TAGS, name);
}

export function isVoidHTMLTag(name: string) {
  return isMember(VOID_HTML_TAGS, name);
}

export function normaliseTag(name: string) {
  if(/^[a-z][a-z\d]*(-[a-z\d]+)*$/.test(name))
    name = name.replace(/(?:^|-)([a-z\d])/g, (_, $1) => $1.toUpperCase());

  if(/^[A-Z][A-Za-z\d]*$/.test(name))
    return name.replace(/(?<=[A-Za-z\d])[A-Z]/g, "-$&").toLowerCase();

  return name.toLowerCase();
}

// Whether a tag makes an SVG element where it stands (R13): `<svg>` itself, or one of the SVG elements
// inside an `<svg>` (`rect`, `text`, `linearGradient`). Inside an `<svg>`, components are written in
// PascalCase as usual; `<foreignObject>`'s children are HTML again.
export function isSvgTag(tag: string, insideSvg: boolean) {
  return tag == "svg" || (insideSvg && isMember(SVG_TAGS, tag));
}
