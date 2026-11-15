import { regexGroup } from "@mana-js/shared";
import {
  closingBrace,
  cookScriptString,
  isScriptKeyword,
  isScriptPunctuator,
  matchScriptOperator,
  NUMBER_REGEX,
  opensArrowParameters,
  resolveScriptNumber,
  resolveScriptPunctuator,
  scriptLiteralEnd,
  terminatorReader,
} from "#internal/script";
import type {
  ScriptCursorMode,
  ScriptLexOptions,
  ScriptNode,
  ScriptReader,
  ScriptRegex,
  ScriptToken,
} from "#parser";
import Cursor from "#parser/Cursor";
import Lexer from "#parser/Lexer";
import ParseError from "#parser/ParseError";
import ScriptParser from "#parser/ScriptParser";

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
    // `...` (R16): before numbers and punctuators, which would read its dots one at a time.
    function spread(cursor) {
      if(cursor.check("...") == null)
        return null;

      const start = cursor.index;

      cursor.advance(3);

      return {
        type: "spread",
        source: "...",
        start,
        end: start + 3,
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
        throw new ParseError("Unclosed string", cursor.index);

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
    // A template literal (R16), read whole: its text, escapes cooked, and each `${…}` parsed as a value of
    // its own, up to the `}` that closes it (so it may hold objects and other template literals).
    function template(cursor) {
      if(!cursor.check(/^`/))
        return null;

      const { source } = cursor;
      const start = cursor.index;
      const end = scriptLiteralEnd(source, start);

      if(end < 0)
        throw new ParseError("Unclosed template literal", start);

      const quasis: string[] = [];
      const expressions: ScriptNode[] = [];
      let text = start + 1;
      let thisOutside: number | null = null;

      for(let position = text; position < end - 1; position++) {
        if(source.charAt(position) == "\\") {
          position++;
        } else if(source.startsWith("${", position)) {
          const close = closingBrace(source, position + 1);

          quasis.push(cookScriptString(source.slice(text, position)));
          const extract = ScriptParser.exec(source.slice(0, close), { start: position + 2, deferThis: true });

          expressions.push(extract.node);
          thisOutside ??= extract.thisOutside;
          text = close + 1;
          position = close;
        }
      }

      quasis.push(cookScriptString(source.slice(text, end - 1)));
      cursor.advance(end - start);

      return {
        type: "template",
        quasis,
        expressions,
        thisOutside,
        source: source.slice(start, end),
        start,
        end,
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

  // Splits one script value into tokens, stopping at `terminator` if one is given.
  static exec(source: string, options: ScriptLexOptions = {}) {
    return new ScriptLexer(source, options.start ?? 0, options.terminator ?? null).execute();
  }

  protected readonly readers;
  private readonly start;
  private readonly terminator;

  private constructor(source: string, start: number, terminator: string | null) {
    super(new Cursor<ScriptCursorMode>(source, start, "default"));

    // A regular expression's reader looks at the token before it, so it's this lexer's own (R17).
    const regex: ScriptReader = cursor => this.regex(cursor);

    this.readers = terminator == null
      ? [regex, ...ScriptLexer.readers]
      : [terminatorReader(terminator), regex, ...ScriptLexer.readers];
    this.start = start;
    this.terminator = terminator;
  }

  // Whitespace is skipped; anything else no reader claimed is an error.
  protected unclaimed() {
    const space = this.cursor.check(/^\s+/);

    if(!space)
      throw new ParseError(`Unexpected "${this.cursor.source.slice(this.cursor.index, this.cursor.index + 1)}"`, this.cursor.index);

    this.cursor.advance(space[0].length);
  }

  // The value ends at its terminator; the template lexer takes over from there.
  protected halted() {
    return this.terminated();
  }

  protected finish() {
    if(this.terminator != null && !this.terminated())
      throw new ParseError(`The value is missing its closing ${this.terminator}`, this.start);
  }

  // `/pattern/flags` (R17), where a value can start: as JavaScript tells a regular expression from division,
  // by the token before the `/`. After a name, a number, a string, a closing bracket or the like, a value
  // has just ended, so it's division. The pattern runs to the next `/` not escaped and not inside a
  // `[…]` class, on one line; the flags are letters. `//` is no regular expression (nor a comment: there are
  // none in a template). The pattern is checked by making it, so a mistake fails here, at the build.
  private regex(cursor: Cursor<ScriptCursorMode>) {
    if(!cursor.check(/^\/(?![/*])/) || !this.startsValue())
      return null;

    const { source } = cursor;
    const start = cursor.index;
    let inClass = false;
    let position = start + 1;

    for(; position < source.length; position++) {
      const char = source.charAt(position);

      if(char == "\n" || char == "\r")
        break;

      if(char == "\\")
        position++;
      else if(char == "[")
        inClass = true;
      else if(char == "]")
        inClass = false;
      else if(char == "/" && !inClass)
        break;
    }

    if(source.charAt(position) != "/")
      throw new ParseError("Unclosed regular expression", start);

    const pattern = source.slice(start + 1, position);
    const flags = /^[A-Za-z]*/.exec(source.slice(position + 1))?.[0] ?? "";
    const end = position + 1 + flags.length;

    try {
      new RegExp(pattern, flags);
    } catch(error) {
      throw new ParseError(`Invalid regular expression /${pattern}/${flags}: ${error instanceof Error ? error.message : String(error)}`, start);
    }

    cursor.advance(end - start);

    return {
      type: "regex",
      pattern,
      flags,
      source: source.slice(start, end),
      start,
      end,
    } satisfies ScriptRegex;
  }

  // Whether a value can start after the last token: at the very start, or after an operator, a punctuator
  // that opens or separates, or a keyword that isn't a value itself.
  private startsValue() {
    const last = this.tokens.at(-1);

    switch(last?.type) {
      case undefined:
      case "arrow":
      case "colon":
      case "comma":
      case "openBrace":
      case "openBracket":
      case "openParenthesis":
      case "operator":
      case "question":
      case "semicolon":
      case "spread":
        return true;
      case "keyword":
        return !["false", "null", "this", "true"].includes(last.name);
      default:
        return false;
    }
  }

  private terminated() {
    return this.tokens.at(-1)?.type == "terminator";
  }
}
