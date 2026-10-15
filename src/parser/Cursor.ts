import { CursorMode } from "#parser";

export default class Cursor {
  private indexState;
  private modeState: CursorMode;
  private readonly source;

  get done() {
    return this.indexState >= this.source.length;
  }

  get index() {
    return this.indexState;
  }

  get mode() {
    return this.modeState;
  }

  constructor(source: string) {
    this.source = source;
    this.indexState = 0;
    this.modeState = "default";
  }

  advance(steps = 1) {
    this.indexState += steps;
  }

  check(target: string): string | null;
  check(pattern: RegExp): RegExpMatchArray | null;
  check(targetOrPattern: string | RegExp) {
    if(typeof targetOrPattern === "string") {
      if(this.source.startsWith(targetOrPattern, this.indexState))
        return targetOrPattern;
    } else {
      const match = this.source.slice(this.indexState).match(targetOrPattern);
  
      if(match && match[0] && match.index == 0)
        return match;
    }

    return null;
  }

  slice(start: number, end = this.indexState) {
    return this.source.slice(start, end);
  }

  switch(mode: CursorMode) {
    if(mode == this.modeState)
      return false;

    this.modeState = mode;

    return true;
  }
}
