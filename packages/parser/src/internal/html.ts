import type { ScriptExtract, ScriptValue } from "#parser";

// A character reference: `&amp;`, `&#38;`, `&#x26;`, or a legacy one written without its semicolon.
const REFERENCE = /&(?:#\d|#x[\da-f]|[a-z])/i;

// Templates read their text and attribute values as the browser reads HTML (R11): `&amp;`, `&quot;`,
// `&#169;` and the rest are decoded, by the browser's own parser, so every named reference works with no
// table to keep. Text follows text's rules; an attribute's value follows an attribute's, so the `&copy`
// in `?a=1&copy=2` stays as written there. Without a document (a parser run outside a page), and for text
// with no `&`, the text is returned as it is.
export function decodeHTMLText(text: string): string {
  if(!REFERENCE.test(text) || typeof document == "undefined")
    return text;

  // A textarea's content is RCDATA: references are decoded, and nothing in it becomes an element.
  const area = document.createElement("textarea");

  area.innerHTML = text;

  return area.value;
}

export function decodeHTMLAttribute(value: string): string {
  if(!REFERENCE.test(value) || typeof document == "undefined")
    return value;

  // The value inside a double-quoted attribute of an inert template, its own quotes written as `&quot;`
  // (which decodes back to them), so a value written between backticks can hold both kinds of quote.
  const template = document.createElement("template");

  template.innerHTML = `<i title="${value.replaceAll('"', "&quot;")}"></i>`;

  return template.content.firstElementChild?.getAttribute("title") ?? value;
}

// Whether text is only HTML's whitespace (space, tab, line feed, form feed, carriage return). A decoded
// `&nbsp;` isn't (R11), though trim() would remove it.
export function isHTMLWhitespace(text: string): boolean {
  return /^[ \t\n\f\r]*$/.test(text);
}

// Parses the script value from `start` to its `terminator` as the browser hands it over (R11): decoded,
// as text (an interpolation) or as an attribute's value (a directive's). A value whose decoding changes
// nothing is parsed where it is. Otherwise `parse` gets the source up to the value with the decoded value
// after it, and no terminator: the decoded value may hold the terminator itself (`:title="&quot;Save&quot;"`).
// The extract then ends at the original's terminator, and positions inside the value count in the decoded
// copy. As in Vue, the value ends at the first terminator: an interpolation with references can't hold `}}`.
// `parse` keeps each caller's own extract type, with no cast.
export function extractDecodedScript<TNode extends ScriptValue>(
  source: string,
  options: {
    start: number;
    terminator: string;
    decode: (text: string) => string;
    parse: (source: string, terminator: string | null) => ScriptExtract<TNode>;
  },
): ScriptExtract<TNode> {
  const { start, terminator, decode, parse } = options;
  const close = source.indexOf(terminator, start);
  const raw = close < 0 ? "" : source.slice(start, close);
  const decoded = decode(raw);

  if(decoded == raw)
    return parse(source, terminator);

  const extract = parse(source.slice(0, start) + decoded, null);
  const end = close + terminator.length;

  return {
    ...extract,
    terminator: {
      type: "terminator",
      value: terminator,
      source: terminator,
      start: close,
      end,
    },
    source: source.slice(start, end),
    end,
  };
}
