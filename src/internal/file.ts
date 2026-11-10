import { regexGroup } from "#internal/regex";
import type { FileAttribute } from "#parser";
import { ParseError } from "#parser";

// An attribute on a block's tag, at the cursor's place in the tag: `lang="ts"`, or `scoped` with no
// value. Values are quoted, as in templates.
const ATTRIBUTE = /\s+(?<name>[^\s"'=<>/]+)(?:\s*=\s*(?:"(?<value>[^"]*)"|(?<bare>[^\s>]+)))?/y;

// The attributes in a block's tag, read from the text between its name and its `>`, which starts at
// `offset` in the file.
export function fileAttributes(text: string, offset: number): FileAttribute[] {
  const attributes: FileAttribute[] = [];

  ATTRIBUTE.lastIndex = 0;

  while(ATTRIBUTE.lastIndex < text.trimEnd().length) {
    const at = ATTRIBUTE.lastIndex;
    const match = ATTRIBUTE.exec(text);

    if(!match) {
      throw new ParseError(
        `Unexpected "${text.slice(at).trim().charAt(0)}" in the tag`,
        offset + at + text.slice(at).search(/\S/),
      );
    }

    const start = offset + at + match[0].search(/\S/);

    if(match.groups?.bare != null)
      throw new ParseError("Values must be quoted", offset + at + match[0].indexOf(match.groups.bare));

    attributes.push({
      name: regexGroup(match, "name"),
      value: match.groups?.value ?? null,
      source: match[0].trim(),
      start,
      end: offset + ATTRIBUTE.lastIndex,
    });
  }

  return attributes;
}
