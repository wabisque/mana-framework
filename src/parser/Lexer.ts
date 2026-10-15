import { Cursor, Reader, StartTagToken, TagTokenKind, Token } from "#parser";
import { isHTMLTag, isVoidHTMLTag, normaliseTag } from "#utilities";

export default class Lexer {
  private static readonly readers: readonly Reader[] = [
    function comment(cursor) {
      if(cursor.mode != "default")
        return null;

      const match = cursor.check(/^<!--([\s\S]*?)(?:-->|$)/);

      if(!match)
        return null;

      console.log(match[0]);

      if(!match[0].endsWith("-->"))
        throw new Error("Unclosed comment.");

      const start = cursor.index;

      cursor.advance(match[0].length);

      return {
        type: "comment",
        content: match[1] ?? "",
        source: match[0],
        start,
        end: cursor.index,
      };
    },
    function startTag(cursor) {
      if(cursor.mode != "default")
        return null;

      const match = cursor.check(/^<([A-Za-z][A-Za-z\d]*(?:-[A-Za-z\d]*)*)/);

      if(!match)
        return null;

      const start = cursor.index;

      cursor.advance(match[0].length);
      cursor.switch("parameter");

      return {
        type: "startTag",
        kind: isVoidHTMLTag(match[1]) ? "void-element"
          : (isHTMLTag(match[1]) ? "element" : "component"),
        tag: match[1],
        name: normaliseTag(match[1]),
        source: match[0],
        start,
        end: cursor.index,
      };
    },
    function tagCap(cursor) {
      if(cursor.mode != "parameter")
        return null;

      const match = cursor.check(/^\s*(\/?)>/);

      if(!match)
        return null;

      const start = cursor.index;

      cursor.advance(match[0].length);
      cursor.switch("default");

      return {
        type: "tagCap",
        sealed: !!match[1],
        source: match[0],
        start,
        end: cursor.index,
      };
    },
    function attribute(cursor) {
      if(cursor.mode != "parameter")
        return null;

      const match = cursor.check(/^\s+([^"'`=/>\s]+)(?:\s*=\s*(?:([^"'`=/>\s]+)|"([^"]*)"|'([^']*)'|`([^`]*)`))?/);

      if(!match)
        return null;

      const start = cursor.index;

      cursor.advance(match[0].length);

      return {
        type: "attribute",
        key: match[1],
        value: match[2] ?? match[3] ?? match[4] ?? match[5] ?? null,
        source: match[0],
        start,
        end: cursor.index,
      };
    },
    function endTag(cursor) {
      if(cursor.mode != "default")
        return null;

      const match = cursor.check(/^<\/([A-Za-z][A-Za-z\d]*(?:-[A-Za-z\d]*)*)\s*>/);

      if(!match)
        return null;

      const start = cursor.index;

      cursor.advance(match[0].length);

      return {
        type: "endTag",
        tag: match[1],
        source: match[0],
        start,
        end: cursor.index,
      };
    }
  ];

  private readonly cursor;
  private notch;
  private tokens?: Token[];

  constructor(source: string) {
    this.cursor = new Cursor(source);
    this.notch = 0;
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

    console.log("[TOKENS]:", this.tokens);

    return this.tokens;
  }

  private flush(end = this.cursor.index) {
    if(!this.tokens)
      throw new Error("Lexer has not been executed yet.");

    if(end > this.notch) {
      const source = this.cursor.slice(this.notch, end);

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
    for(const reader of Lexer.readers) {
      const token = reader(this.cursor);

      if(token)
        return token;
    }

    return null;
  }
}
