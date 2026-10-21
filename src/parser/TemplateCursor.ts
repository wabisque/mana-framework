import type { TemplateCursorMode } from "#parser";

export default class TemplateCursor {
  readonly source;

  private indexState;
  private modeState: TemplateCursorMode;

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
    const slice = this.source.slice(this.indexState);

    if(typeof targetOrPattern === "string") {
      if(slice.startsWith(targetOrPattern))
        return targetOrPattern;
    } else {
      const match = slice.match(targetOrPattern);
  
      if(match && match[0] && match.index == 0)
        return match;
    }

    return null;
  }

  switch(mode: TemplateCursorMode) {
    if(mode == this.modeState)
      return false;

    this.modeState = mode;

    return true;
  }
}
