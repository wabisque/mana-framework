import { isCustomDirective, validateDirective } from "#internal/directive";
import { regexGroup } from "#internal/regex";
import {
  type ScriptExtract,
  type TemplateCustomDirective,
  type TemplateDirectiveModifiers,
  type TemplateIfDirective,
  type TemplateReader,
  type TemplateToken,
} from "#parser";
import ScriptParser from "#parser/ScriptParser";
import TemplateCursor from "#parser/TemplateCursor";
import { isHTMLTag, isVoidHTMLTag, normaliseTag } from "#utilities";

export default class TemplateLexer {
  private static readonly readers: readonly TemplateReader[] = [
    function interpolation(cursor) {
      if(cursor.mode != "default")
        return null;

      const match = cursor.check("{{");

      if(match == null)
        return null;

      const start = cursor.index;
      const value = new ScriptParser(cursor.source, start + match.length, "}}")
        .execute();
      const end = value.end;
      const source = cursor.source.slice(start, end);

      cursor.advance(source.length);

      return {
        type: "interpolation",
        value,
        source,
        start,
        end,
      };
    },
    function comment(cursor) {
      if(cursor.mode != "default")
        return null;

      const match = cursor.check(/^<!--([\s\S]*?)(?:-->|$)/);

      if(!match)
        return null;

      if(!match[0].endsWith("-->"))
        throw new Error("Unclosed comment.");

      const start = cursor.index;
      const source = match[0];
      const end = start + source.length;
      const content = match[1] ?? "";

      cursor.advance(source.length);

      return {
        type: "comment",
        content,
        source,
        start,
        end,
      };
    },
    function start_tag(cursor) {
      if(cursor.mode != "default")
        return null;

      const match = cursor.check(/^<([A-Za-z][A-Za-z\d]*(?:-[A-Za-z\d]*)*)/);

      if(!match)
        return null;

      const start = cursor.index;
      const source = match[0];
      const end = start + source.length;
      const tag = regexGroup(match, 1);
      const name = normaliseTag(tag);
      const kind = isHTMLTag(tag) ? "element" : "component";
      const isVoid = isVoidHTMLTag(tag);

      cursor.advance(source.length);
      cursor.switch("parameter");

      return {
        type: "start_tag",
        kind,
        tag,
        name,
        isVoid,
        source,
        start,
        end,
      };
    },
    function tag_cap(cursor) {
      if(cursor.mode != "parameter")
        return null;

      const match = cursor.check(/^\s*(\/?)>/);

      if(!match)
        return null;

      const start = cursor.index;
      const source = match[0];
      const end = start + source.length;
      const sealed = !!match[1];

      cursor.advance(source.length);
      cursor.switch("default");

      return {
        type: "tag_cap",
        sealed,
        source,
        start,
        end,
      };
    },
    function directive(cursor) {
      if(cursor.mode != "parameter")
        return null;

      const match = cursor.check(/^\s+m-([a-z]+)(?:\s*(=)\s*(["'`])?)?/);

      if(!match)
        return null;

      const start = cursor.index;
      const offset = start + match[0].length;
      const assigned = !!match[3];
      const quote = match[4];
      let value: ScriptExtract | null = null;

      if(assigned)
        value = new ScriptParser(cursor.source, offset, quote).execute();

      const name = regexGroup(match, 1);
      const argument = null;

      if(!validateDirective(name, argument, value))
        return null;

      const end = value?.end ?? (start + match[0].length);
      const source = cursor.source.slice(start, end);
      const modifiers: TemplateDirectiveModifiers = {};

      cursor.advance(source.length);

      switch(name) {
        case "if":
          if(!value)
            throw new Error(`m-if needs a value (at ${start}).`);

          return {
            type: "directive",
            name,
            argument,
            value,
            modifiers: {},
            tag: "control",
            isCustom: false,
            source,
            start,
            end,
          } satisfies TemplateIfDirective;
        default:
          if(!isCustomDirective(name))
            throw new Error(`m-${name} isn't supported yet (at ${start}).`);

          return {
            type: "directive",
            name,
            argument,
            value,
            modifiers,
            tag: null,
            isCustom: true,
            source,
            start,
            end,
          } satisfies TemplateCustomDirective;
      }
    },
    function attribute(cursor) {
      if(cursor.mode != "parameter")
        return null;

      const match = cursor.check(/^\s+([^"'`=/>\s]+)(?:\s*=\s*(?:([^"'`=/>\s]+)|"([^"]*)"|'([^']*)'|`([^`]*)`))?/);

      if(!match)
        return null;

      const start = cursor.index;
      const source = match[0];
      const end = start + source.length;
      const key = regexGroup(match, 1);
      const value = match[2] || match[3] || match[4] || match[5] || null;

      cursor.advance(source.length);

      return {
        type: "attribute",
        key,
        value,
        source,
        start,
        end,
      };
    },
    function end_tag(cursor) {
      if(cursor.mode != "default")
        return null;

      const match = cursor.check(/^<\/([A-Za-z][A-Za-z\d]*(?:-[A-Za-z\d]*)*)\s*>/);

      if(!match)
        return null;

      const start = cursor.index;
      const source = match[0];
      const end = start + source.length;
      const tag = regexGroup(match, 1);

      cursor.advance(source.length);

      return {
        type: "end_tag",
        tag,
        source,
        start,
        end,
      };
    }
  ];

  private readonly cursor;
  private notch;
  private tokens?: TemplateToken[];

  constructor(source: string, start = 0) {
  this.cursor = new TemplateCursor(source, start);
    this.notch = start;
  }

  execute() {
    if(!this.tokens) {
      this.tokens = [];

      while(!this.cursor.done) {
        const position = this.cursor.index;
        const token = this.read();

        if(token) {
          this.flush(token.start);

          if(this.cursor.index <= position)
            throw new Error("Lexer reader did not advance the cursor.");

          this.tokens.push(token);
          this.notch = this.cursor.index;
        } else {
          if(this.cursor.mode != "default")
            throw new Error("Invalid character.")
  
          this.cursor.advance();
        }
      }

      this.flush();
    }

    return this.tokens;
  }

  private flush(end = this.cursor.index) {
    if(!this.tokens)
      throw new Error("Lexer has not been executed yet.");

    if(end > this.notch) {
      const source = this.cursor.source.slice(this.notch, end);

      this.tokens.push({
        type: "text",
        content: source,
        source,
        start: this.notch,
        end,
      });
    }
  }

  private read() {
    for(const reader of TemplateLexer.readers) {
      const token = reader(this.cursor);

      if(token)
        return token;
    }

    return null;
  }
}
