import { ParseError } from "@mana-js/parser";
import { isMember, setOf } from "@mana-js/shared";

// The at-rules whose block holds rules, whose selectors are scoped too; any other's block is left as it's
// written (`@keyframes`, `@font-face`, `@page`), as is any rule's own block of declarations.
const GROUPING_AT_RULES = setOf([
  "container",
  "layer",
  "media",
  "starting-style",
  "supports",
]);

// A pseudo-element: `::before`, or one of those CSS still takes with a single colon.
const PSEUDO_ELEMENT = /^(?:::|:(?:after|before|first-letter|first-line)(?![\w-]))/i;

// Rewrites a scoped style's CSS (F3) so each of its rules reaches only the elements carrying `mark`: the
// mark goes on the last part of each selector, before a pseudo-element (`.card h2::before` becomes
// `.card h2[data-m-1a2b3c4d]::before`), and a selector's `:deep(…)` reaches into child components, the
// mark going on what comes before it (`.card :deep(.title)` becomes `.card[data-m-1a2b3c4d] .title`).
// `offset` is where the CSS starts in its file, so a mistake in it is placed in the file.
export function scopeStyle(css: string, mark: string, offset: number) {
  return scopeRules({ css, mark, offset }, 0, null);
}

interface StyleSource {
  css: string;
  mark: string;
  offset: number;
}

// The rules from `start`, up to the `}` closing the block they're in (at `close`), or to the end.
function scopeRules(style: StyleSource, start: number, close: number | null): string {
  const { css } = style;
  const end = close ?? css.length;
  let output = "";
  let index = start;

  while(index < end) {
    const space = /^\s+/.exec(css.slice(index, end));

    if(space) {
      output += space[0];
      index += space[0].length;
      continue;
    }

    if(css.startsWith("/*", index)) {
      const after = commentEnd(style, index);

      output += css.slice(index, after);
      index = after;
      continue;
    }

    if(css[index] == "}")
      throw new ParseError(`Unexpected "}"`, style.offset + index);

    // A rule's prelude, up to its block, or an at-rule's statement, up to its `;`.
    const brace = preludeEnd(style, index, end);
    const prelude = css.slice(index, brace);
    const atRule = /^@(?<name>[\w-]+)/.exec(prelude);

    if(brace == end || css[brace] == ";") {
      if(!atRule)
        throw new ParseError("Expected a rule: a selector, then its { … }", style.offset + index);

      output += css.slice(index, Math.min(brace + 1, end));
      index = Math.min(brace + 1, end);
      continue;
    }

    const closing = blockEnd(style, brace);

    if(atRule) {
      const name = atRule.groups?.name?.toLowerCase() ?? "";

      output += isMember(GROUPING_AT_RULES, name)
        ? `${prelude}{${scopeRules(style, brace + 1, closing)}}`
        : css.slice(index, closing + 1);
    } else {
      output += `${scopeSelectors(style, prelude, index)}${css.slice(brace, closing + 1)}`;
    }

    index = closing + 1;
  }

  return output;
}

// Each selector in a list, scoped; the space around each is kept. A comment in a selector counts for
// nothing, as CSS reads it (`.a/**/.b` is `.a.b`), so it's left out.
function scopeSelectors(style: StyleSource, list: string, at: number) {
  return topLevelSplit(withoutComments(list), ",")
    .map(({ text, start }) => {
      const selector = text.trim();

      if(!selector)
        throw new ParseError("Expected a selector", style.offset + at + start);

      const lead = text.slice(0, text.indexOf(selector));
      const trail = text.slice(lead.length + selector.length);

      return `${lead}${scopeSelector(style, selector, at + start + lead.length)}${trail}`;
    })
    .join(",");
}

// One selector, scoped: the mark on its last compound, or on what comes before its `:deep(…)`.
function scopeSelector(style: StyleSource, selector: string, at: number) {
  const mark = `[${style.mark}]`;
  const deep = topLevelIndex(selector, /^:deep\(/i);

  if(deep == null)
    return markLast(selector, mark);

  const open = deep + ":deep".length;
  const close = matchingParenthesis(selector, open);

  if(close == null)
    throw new ParseError(`The "(" is never closed`, style.offset + at + open);

  const inside = selector.slice(open + 1, close).trim();

  if(!inside)
    throw new ParseError(":deep() needs a selector", style.offset + at + deep);

  const before = selector.slice(0, deep).trimEnd();

  return `${before ? markLast(before, mark) : mark} ${inside}${selector.slice(close + 1)}`;
}

// The mark on the last compound selector, before a pseudo-element if it has one.
function markLast(selector: string, mark: string) {
  const compound = lastCompoundStart(selector);
  const pseudo = topLevelIndex(selector.slice(compound), PSEUDO_ELEMENT);
  const place = pseudo == null ? selector.length : compound + pseudo;

  return `${selector.slice(0, place)}${mark}${selector.slice(place)}`;
}

// Where the last compound selector starts: after the last combinator (space, `>`, `+` or `~`) outside
// brackets, parentheses and strings.
function lastCompoundStart(selector: string) {
  let start = 0;

  scanTopLevel(selector, (character, index) => {
    if(/[\s>+~]/.test(character))
      start = index + 1;
  });

  return start;
}

// The first place outside brackets, parentheses and strings where `pattern` matches, or null.
function topLevelIndex(text: string, pattern: RegExp) {
  let found: number | null = null;

  scanTopLevel(text, (_, index) => {
    if(found == null && pattern.test(text.slice(index)))
      found = index;
  });

  return found;
}

// `text` without its comments; strings in it are kept whole.
function withoutComments(text: string) {
  let output = "";

  for(let index = 0; index < text.length; index++) {
    const character = text.charAt(index);

    if(character == '"' || character == "'") {
      const end = stringEnd(text, index);

      output += text.slice(index, end);
      index = end - 1;
    } else if(text.startsWith("/*", index)) {
      const close = text.indexOf("*/", index + 2);

      index = close < 0 ? text.length : close + 1;
    } else {
      output += character;
    }
  }

  return output;
}

// The parts of `text` between its top-level `separator`s, each with where it starts.
function topLevelSplit(text: string, separator: string) {
  const parts: { text: string; start: number }[] = [];
  let start = 0;

  scanTopLevel(text, (character, index) => {
    if(character == separator) {
      parts.push({ text: text.slice(start, index), start });
      start = index + 1;
    }
  });

  parts.push({ text: text.slice(start), start });

  return parts;
}

// Calls `visit` for each character of `text` that's outside brackets, parentheses and strings.
function scanTopLevel(text: string, visit: (character: string, index: number) => void) {
  let depth = 0;

  for(let index = 0; index < text.length; index++) {
    const character = text.charAt(index);

    if(character == '"' || character == "'") {
      index = stringEnd(text, index) - 1;
      continue;
    }

    if(character == "(" || character == "[")
      depth++;
    else if(character == ")" || character == "]")
      depth--;
    else if(depth == 0)
      visit(character, index);
  }
}

// Where the `)` matching the `(` at `open` is, or null if it's never closed.
function matchingParenthesis(text: string, open: number) {
  let depth = 0;

  for(let index = open; index < text.length; index++) {
    const character = text.charAt(index);

    if(character == '"' || character == "'")
      index = stringEnd(text, index) - 1;
    else if(character == "(")
      depth++;
    else if(character == ")" && --depth == 0)
      return index;
  }

  return null;
}

// Where a rule's prelude ends: at its `{`, an at-rule statement's `;`, or `end`. Strings and comments in it
// are stepped over, and its brackets must close.
function preludeEnd(style: StyleSource, start: number, end: number) {
  const { css } = style;
  const open: number[] = [];

  for(let index = start; index < end; index++) {
    const character = css.charAt(index);

    if(character == '"' || character == "'") {
      index = stringEnd(css, index, style) - 1;
    } else if(css.startsWith("/*", index)) {
      index = commentEnd(style, index) - 1;
    } else if(character == "(" || character == "[") {
      open.push(index);
    } else if(character == ")" || character == "]") {
      open.pop();
    } else if((character == "{" || character == ";") && !open.length) {
      return index;
    } else if(character == "{" || character == ";") {
      const unclosed = open.at(-1) ?? index;

      throw new ParseError(`The "${css.charAt(unclosed)}" is never closed`, style.offset + unclosed);
    } else if(character == "}") {
      throw new ParseError(`Unexpected "}"`, style.offset + index);
    }
  }

  return end;
}

// Where the block opened at `open` closes: the index of its `}`.
function blockEnd(style: StyleSource, open: number) {
  const { css } = style;
  let depth = 0;

  for(let index = open; index < css.length; index++) {
    const character = css.charAt(index);

    if(character == '"' || character == "'")
      index = stringEnd(css, index, style) - 1;
    else if(css.startsWith("/*", index))
      index = commentEnd(style, index) - 1;
    else if(character == "{")
      depth++;
    else if(character == "}" && --depth == 0)
      return index;
  }

  throw new ParseError(`The "{" is never closed`, style.offset + open);
}

// Just after the comment starting at `start`.
function commentEnd(style: StyleSource, start: number) {
  const close = style.css.indexOf("*/", start + 2);

  if(close < 0)
    throw new ParseError("Unclosed comment", style.offset + start);

  return close + 2;
}

// Just after the string starting at `start`; a string can't run past its line. Without `style`, an
// unclosed string runs to the end, as a selector being scoped is already known to be whole.
function stringEnd(text: string, start: number, style?: StyleSource) {
  const quote = text.charAt(start);

  for(let index = start + 1; index < text.length; index++) {
    const character = text.charAt(index);

    if(character == "\\")
      index++;
    else if(character == quote)
      return index + 1;
    else if(character == "\n" && style)
      throw new ParseError("Unclosed string", style.offset + start);
  }

  if(style)
    throw new ParseError("Unclosed string", style.offset + start);

  return text.length;
}
