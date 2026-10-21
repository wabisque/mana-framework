import { isScriptKeyword } from "#internal/script";
import type { ScriptReader, ScriptToken } from "#parser";
import ScriptCursor from "#parser/ScriptCursor";

export default class ScriptLexer {
  private static readonly readers: readonly ScriptReader[] = [
    function word(cursor) {
      const match = cursor.check(/^[A-Za-z_$][\w$]*/);

      if(!match)
        return null;

      const start = cursor.index;

      cursor.advance(match[0].length);

      return {
        type: isScriptKeyword(match[0])
          ? "keyword"
          : "identifier",
        name: match[0],
        source: match[0],
        start,
        end: start + match[0].length,
      };
    },
  ];

  private readonly cursor;
  private readonly start;
  private readonly terminator;
  private tokens?: ScriptToken[];

  constructor(source: string, start = 0, terminator: string | null = null) {
    this.cursor = new ScriptCursor(source, start);
    this.start = start;
    this.terminator = terminator;
  }

  execute() {
    if(!this.tokens) {
      this.tokens = [];

      while(!this.cursor.done) {
        if(this.terminator != null) {
          const match = this.cursor.check(this.terminator);

          if(match != null) {
            this.tokens.push({
              type: "terminator",
              value: match,
              source: match,
              start: this.cursor.index,
              end: this.cursor.index + match.length,
            });
  
            break;
          }
        }

        const space = this.cursor.check(/^\s+/);

        if(space) {
          this.cursor.advance(space[0].length);

          continue;
        }

        const position = this.cursor.index;
        const token = this.read();

        if(!token)
          throw new Error(`Unexpected "${this.cursor.source.slice(position, position + 1)}" at ${position}.`);

        if(this.cursor.index <= position)
          throw new Error("Lexer reader did not advance the cursor.");

        this.tokens.push(token);
      }

      if(this.terminator && !this.cursor.check(this.terminator))
        throw new Error(`The value starting at ${this.start} is missing its closing ${this.terminator}.`);
    }

    return this.tokens;
  }

  private read() {
    for(const reader of ScriptLexer.readers) {
      const token = reader(this.cursor);

      if(token)
        return token;
    }

    return null;
  }
}
