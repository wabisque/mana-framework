import { lineAndColumn } from "#internal/source";
import type { SourcePoint } from "#parser";

// A mistake in a template or in an expression in one (R2, F2), and where it is. Its position is an offset
// into what was being parsed; the parser that met it works out the line and column there with locate(),
// so the message reads "Expected </div> but found </span> (line 3, column 7).". The compiler reports
// the same place in the file instead: `src/views/Invoice.mana:42:7` (F2).
export default class ParseError extends Error {
  readonly description;
  readonly position;

  private point: SourcePoint | null;

  // The line and column, once locate() has worked them out.
  get line() {
    return this.point?.line ?? null;
  }

  get column() {
    return this.point?.column ?? null;
  }

  constructor(description: string, position: number) {
    super(`${description} (at ${position}).`);

    this.name = "ParseError";
    this.description = description;
    this.position = position;
    this.point = null;
  }

  // Works out the line and column in `source`, and says them in the message. Only the first call counts:
  // an expression's parser locates its mistake before the template's parser sees it, in the same source.
  locate(source: string) {
    if(this.point)
      return;

    this.point = lineAndColumn(source, this.position);
    this.message = `${this.description} (line ${this.point.line}, column ${this.point.column}).`;
  }
}
