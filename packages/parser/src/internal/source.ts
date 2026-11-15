import type { SourcePoint } from "#parser";

// A line break as the browser and editors count them: \r\n, \n or \r.
const LINE_BREAK = /\r\n|\n|\r/g;

// Where an offset into `source` is, as editors show it: its line and its column, both counted from 1. A
// column counts UTF-16 code units, and a tab is one.
export function lineAndColumn(source: string, position: number): SourcePoint {
  const before = source.slice(0, Math.max(0, Math.min(position, source.length)));
  let line = 1;
  let lineStart = 0;

  for(const match of before.matchAll(LINE_BREAK)) {
    line++;
    lineStart = match.index + match[0].length;
  }

  return {
    line,
    column: before.length - lineStart + 1,
  };
}
