import {
  cookScriptString,
  isScriptKeyword,
  isScriptPunctuator,
  matchScriptOperator,
  NUMBER_REGEX,
  opensArrowParameters,
  resolveScriptNumber,
  resolveScriptPunctuator,
} from "#internal/script";
import { regexGroup } from "#internal/regex";
import type {
  ScriptCursorMode,
  ScriptLexOptions,
  ScriptReader,
  ScriptToken,
} from "#parser";
import Cursor from "#parser/Cursor";
import Lexer from "#parser/Lexer";

export default class ScriptLexer extends Lexer<ScriptToken, ScriptCursorMode> {
  private static readonly readers: readonly ScriptReader[] = [
    function word(cursor) {
      const match = cursor.check(/^[A-Za-z_$][\w$]*/);

      if(!match)
        return null;

      const start = cursor.index;
      const name = match[0];

      cursor.advance(name.length);

      return {
        type: isScriptKeyword(name) ? "keyword" : "identifier",
        name,
        source: name,
        start,
        end: start + name.length,
      };
    },
    // Before punctuators, so `.5` is a number rather than a `.`.
    function number(cursor) {
      const match = cursor.check(NUMBER_REGEX);

      if(!match)
        return null;

      const start = cursor.index;
      const source = match[0];

      cursor.advance(source.length);

      return {
        type: "number",
        value: resolveScriptNumber(source),
        source,
        start,
        end: start + source.length,
      };
    },
    function string(cursor) {
      if(!cursor.check(/^['"]/))
        return null;

      // A quote, then anything but that quote, a backslash or a line break, or any escaped character.
      const match = cursor.check(/^(?<quote>['"])(?<value>(?:(?!\k<quote>)[^\\\n]|\\.)*)\k<quote>/);

      if(!match)
        throw new Error(`Unclosed string at ${cursor.index}.`);

      const start = cursor.index;
      const source = match[0];

      cursor.advance(source.length);

      return {
        type: "string",
        value: cookScriptString(regexGroup(match, "value")),
        source,
        start,
        end: start + source.length,
      };
    },
    function arrow(cursor) {
      const match = cursor.check(/^=>(?<block>\s*\{)?/);

      if(!match)
        return null;

      const start = cursor.index;

      cursor.advance(2);

      return {
        type: "arrow",
        block: match.groups?.block != null,
        source: "=>",
        start,
        end: start + 2,
      };
    },
    function parenthesis(cursor) {
      if(cursor.check("(") == null)
        return null;

      const start = cursor.index;

      cursor.advance(1);

      return {
        type: "openParenthesis",
        arrow: opensArrowParameters(cursor.source, start),
        source: "(",
        start,
        end: start + 1,
      };
    },
    // `?.`, but not `a ?.5 : b`, where the `?` is a conditional's and `.5` a number.
    function optionalChain(cursor) {
      if(!cursor.check(/^\?\.(?!\d)/))
        return null;

      const start = cursor.index;

      cursor.advance(2);

      return {
        type: "optionalChain",
        source: "?.",
        start,
        end: start + 2,
      };
    },
    function operator(cursor) {
      const symbol = matchScriptOperator(cursor.source, cursor.index);

      if(!symbol)
        return null;

      const start = cursor.index;

      cursor.advance(symbol.length);

      return {
        type: "operator",
        symbol,
        source: symbol,
        start,
        end: start + symbol.length,
      };
    },
    function punctuator(cursor) {
      const symbol = cursor.source[cursor.index] ?? "";

      if(!isScriptPunctuator(symbol))
        return null;

      const start = cursor.index;

      cursor.advance(symbol.length);

      return {
        type: resolveScriptPunctuator(symbol),
        source: symbol,
        start,
        end: start + symbol.length,
      };
    },
  ];

  // Builds the reader for a value's closing terminator ("}}" or the quote it opened with).
  // It goes first in the list, so the terminator wins over every other reader.
  private static closing(value: string): ScriptReader {
    return function terminator(cursor) {
      const match = cursor.check(value);

      if(match == null)
        return null;

      const start = cursor.index;

      cursor.advance(match.length);

      return {
        type: "terminator",
        value: match,
        source: match,
        start,
        end: start + match.length,
      };
    };
  }

  // Splits one script value into tokens, stopping at `terminator` if one is given.
  static exec(source: string, options: ScriptLexOptions = {}) {
    return new ScriptLexer(source, options.start ?? 0, options.terminator ?? null).execute();
  }

  protected readonly readers;
  private readonly start;
  private readonly terminator;

  private constructor(source: string, start: number, terminator: string | null) {
    super(new Cursor<ScriptCursorMode>(source, start, "default"));

    this.readers = terminator == null
      ? ScriptLexer.readers
      : [ScriptLexer.closing(terminator), ...ScriptLexer.readers];
    this.start = start;
    this.terminator = terminator;
  }

  // Whitespace is skipped; anything else no reader claimed is an error.
  protected unclaimed() {
    const space = this.cursor.check(/^\s+/);

    if(!space)
      throw new Error(`Unexpected "${this.cursor.source.slice(this.cursor.index, this.cursor.index + 1)}" at ${this.cursor.index}.`);

    this.cursor.advance(space[0].length);
  }

  // The value ends at its terminator; the template lexer takes over from there.
  protected halted() {
    return this.terminated();
  }

  protected finish() {
    if(this.terminator != null && !this.terminated())
      throw new Error(`The value starting at ${this.start} is missing its closing ${this.terminator}.`);
  }

  private terminated() {
    return this.tokens.at(-1)?.type == "terminator";
  }
}
