// Walks a source string for a lexer. `TMode` is the set of modes the lexer switches between.
export default class Cursor<TMode extends string> {
  readonly source;

  private indexState;
  private modeState;

  get done() {
    return this.indexState >= this.source.length;
  }

  get index() {
    return this.indexState;
  }

  get mode() {
    return this.modeState;
  }

  constructor(source: string, start: number, mode: TMode) {
    this.source = source;
    this.indexState = start;
    this.modeState = mode;
  }

  advance(steps = 1) {
    this.indexState += steps;
  }

  check(target: string): string | null;
  check(pattern: RegExp): RegExpMatchArray | null;
  check(targetOrPattern: string | RegExp) {
    if(typeof targetOrPattern == "string")
      return this.source.startsWith(targetOrPattern, this.indexState) ? targetOrPattern : null;

    const match = this.source.slice(this.indexState).match(targetOrPattern);

    return match && match[0] && match.index == 0 ? match : null;
  }

  switch(mode: TMode) {
    if(mode == this.modeState)
      return false;

    this.modeState = mode;

    return true;
  }
}
