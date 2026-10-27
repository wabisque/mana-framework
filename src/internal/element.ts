import { isMember, setOf } from "#internal/core";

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

// The built-in components (artefacts): `<component>` (renders whichever component its `is` names),
// `<template>` (a group of nodes with no element of its own) and `<slot>` (where a component shows the
// content its tag was given, C9). Only these exact lowercase names.
export const ARTEFACT_TAGS = setOf([
  "component",
  "slot",
  "template",
]);

export function isArtefactTag(name: string) {
  return isMember(ARTEFACT_TAGS, name);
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
