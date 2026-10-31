import { isMember, setOf } from "#internal/core";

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
// shows the content its tag was given, C9) and `<Teleport>` (renders its children elsewhere, C7).
export const ARTEFACT_TAGS = setOf([
  "component",
  "slot",
  "teleport",
  "template",
]);

// Artefacts are written like components, in PascalCase (`<Slot>`) or kebab-case (`<slot>`), and they're
// looked up first: before native elements, so `<template>` and `<slot>` are always artefacts, and before
// components, so none can be registered under their names.
export function isArtefactTag(tag: string) {
  return isMember(ARTEFACT_TAGS, normaliseTag(tag));
}

export function isHTMLTag(name: string) {
  return /^[a-z][a-z\d]*$/.test(name)
    && !(document.createElement(name) instanceof HTMLUnknownElement);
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
