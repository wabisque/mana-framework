import type Cursor from "#parser/Cursor";
import type { Reader, Token } from "#parser";

// The loop every lexer shares: try the readers in order and keep the first token one returns.
// A subclass never touches the loop; it fills in the hooks below, which are the only places
// lexers differ.
export default abstract class Lexer<TToken extends Token, TMode extends string> {
  protected abstract readonly readers: readonly Reader<TToken, TMode>[];
  protected readonly cursor;
  protected readonly tokens: TToken[];

  protected constructor(cursor: Cursor<TMode>) {
    this.cursor = cursor;
    this.tokens = [];
  }

  protected execute(): TToken[] {
    while(!this.cursor.done && !this.halted()) {
      const position = this.cursor.index;
      const token = this.read();

      if(token) {
        if(this.cursor.index <= position)
          throw new Error(`A reader matched at ${position} without advancing.`);

        this.claimed(token);
        this.tokens.push(token);
      } else {
        this.unclaimed();

        if(this.cursor.index <= position)
          throw new Error(`Nothing advanced past ${position}.`);
      }
    }

    this.finish();

    return this.tokens;
  }

  // No reader recognised the character at the cursor: advance past it, or throw.
  protected abstract unclaimed(): void;

  // A reader produced `token`; called just before it's added.
  protected claimed(_token: TToken) {}

  // Called once the loop stops, at the end of the source or when halted() says so.
  protected finish() {}

  // Return true to stop before the end of the source.
  protected halted() {
    return false;
  }

  private read() {
    for(const reader of this.readers) {
      const token = reader(this.cursor);

      if(token)
        return token;
    }

    return null;
  }
}
