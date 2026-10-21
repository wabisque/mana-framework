import type { ScriptCursorMode } from "#parser";

export default class ScriptCursor {
  readonly source;

  private indexState;
  private modeState: ScriptCursorMode;

  get done() {
    return this.indexState >= this.source.length;
  }

  get index() {
    return this.indexState;
  }

  get mode() {
    return this.modeState;
  }

  constructor(source: string, start: number) {
    this.source = source;
    this.modeState = "default";
    this.indexState = start;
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

  switch(mode: ScriptCursorMode) {
    if(mode == this.modeState)
      return false;

    this.modeState = mode;

    return true;
  }
}
