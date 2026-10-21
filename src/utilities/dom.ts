const VOID_HTML_TAGS = new Set([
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

export function isHTMLTag(tag: string) {
  return /^[a-z][a-z\d]*$/.test(tag)
    && !(document.createElement(tag) instanceof HTMLUnknownElement);
}

export function isVoidHTMLTag(tag: string) {
  return VOID_HTML_TAGS.has(tag);
}

export function normaliseTag(tag: string) {
  if(/^[a-z][a-z\d]*(-[a-z\d]+)*$/.test(tag))
    tag = tag.replace(/(?:^|-)([a-z\d])/g, (_, $1) => $1.toUpperCase());

  if(/^[A-Z][A-Za-z\d]*$/.test(tag))
    return tag.replace(/(?<=[A-Za-z\d])[A-Z]/g, "-$&").toLowerCase();

  return tag.toLowerCase();
}
