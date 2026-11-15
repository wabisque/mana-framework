import { regexGroup } from "@mana-js/shared";
import { fileAttributes } from "#internal/file";
import type {
  FileCursorMode,
  FileReader,
  FileToken,
} from "#parser";
import Cursor from "#parser/Cursor";
import Lexer from "#parser/Lexer";
import ParseError from "#parser/ParseError";
import TemplateParser from "#parser/TemplateParser";

// Reads the top level of a `.mana` file (F1): a `<template>`, a `<script>` and `<style>`s, in any order,
// with only whitespace and comments between them. The template is handed to the template parser, which
// reads it where it is, up to its own `</template>` (F2), so its offsets and mistakes are the file's;
// a script or style is its text, up to its end tag, as HTML reads them.
export default class FileLexer extends Lexer<FileToken, FileCursorMode> {
  private static readonly readers: readonly FileReader[] = [
    function block(cursor) {
      const match = cursor.check(/^<(?<name>template|script|style)(?<attributes>(?:\s[^>]*)?)>/);

      if(!match)
        return null;

      const start = cursor.index;
      const name = regexGroup(match, "name");
      const attributes = fileAttributes(match.groups?.attributes ?? "", start + 1 + name.length);
      const opened = start + match[0].length;

      if(name == "template") {
        // Parsed afresh each time: a dev server sees each version of a file once (TemplateParseOptions).
        const content = TemplateParser.exec(cursor.source, { start: opened, terminator: "template", cache: false });
        const close = cursor.source.slice(content.end).match(/^<\/template\s*>/);
        const end = content.end + (close?.[0].length ?? 0);

        cursor.advance(end - start);

        return {
          type: "template",
          attributes,
          content,
          source: cursor.source.slice(start, end),
          start,
          end,
        };
      }

      const close = new RegExp(`</${name}\\s*>`).exec(cursor.source.slice(opened));

      if(!close)
        throw new ParseError(`The <${name}> block is missing its </${name}>`, start);

      const closed = opened + close.index;
      const end = closed + close[0].length;

      cursor.advance(end - start);

      return {
        type: name == "script" ? "script" : "style",
        attributes,
        content: {
          source: cursor.source.slice(opened, closed),
          start: opened,
          end: closed,
        },
        source: cursor.source.slice(start, end),
        start,
        end,
      };
    },
  ];

  // Reads a file's blocks.
  static exec(source: string): FileToken[] {
    return new FileLexer(source).execute();
  }

  protected readonly readers;

  private constructor(source: string) {
    super(new Cursor<FileCursorMode>(source, 0, "default"));

    this.readers = FileLexer.readers;
  }

  // Between blocks: whitespace and comments, which are skipped; anything else is a mistake.
  protected unclaimed() {
    const space = this.cursor.check(/^\s+/);

    if(space) {
      this.cursor.advance(space[0].length);

      return;
    }

    const comment = this.cursor.check(/^<!--[\s\S]*?-->/);

    if(comment) {
      this.cursor.advance(comment[0].length);

      return;
    }

    if(this.cursor.check("<!--"))
      throw new ParseError("Unclosed comment", this.cursor.index);

    throw new ParseError("Expected a <template>, <script> or <style> block", this.cursor.index);
  }
}
