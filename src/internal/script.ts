import { isMember, setOf } from "#internal/shared";
import type {
  ScriptIdentifier,
  ScriptLiteral,
  ScriptNode,
  ScriptPatternTarget,
  ScriptPunctuatorType,
  ScriptReader,
  ScriptStatement,
  SourceSpan,
} from "#parser";
import { ParseError } from "#parser";

const ESCAPES: Readonly<Record<string, string>> = {
  "0": "\0",
  b: "\b",
  f: "\f",
  n: "\n",
  r: "\r",
  t: "\t",
  v: "\v",
};

// What opens a string or a template literal.
const QUOTES = setOf(["'", '"', "`"]);

export const KEYWORDS = setOf([
  "await",
  "break",
  "case",
  "catch",
  "class",
  "const",
  "continue",
  "debugger",
  "default",
  "delete",
  "do",
  "else",
  "enum",
  "export",
  "extends",
  "false",
  "finally",
  "for",
  "function",
  "if",
  "implements",
  "import",
  "in",
  "instanceof",
  "interface",
  "let",
  "new",
  "null",
  "package",
  "private",
  "protected",
  "public",
  "return",
  "static",
  "super",
  "switch",
  "this",
  "throw",
  "true",
  "try",
  "typeof",
  "var",
  "void",
  "while",
  "with",
  "yield",
]);

// Reserved words that are values in their own right.
export const VALUE_KEYWORDS = {
  true: true,
  false: false,
  null: null,
} as const satisfies Record<string, ScriptLiteral["value"]>;

// Every operator by kind, with how tightly it binds: higher binds tighter. The numbers are
// JavaScript's own, so later operators slot in between.
// - binary: groups left to right, `a === b === c` is `(a === b) === c`, except `**` (see RIGHT_TO_LEFT).
// - logical: like binary, but the right side is only evaluated when it's needed.
// - prefix: binds tighter than any binary operator, but looser than member access: `!a.b` is `!(a.b)`.
//   `typeof` is a word, so it arrives as a keyword; the stage looks it up here too.
// - assignment: binds loosest but for the comma and groups right to left, `a = b = c` is `a = (b = c)`.
//   `a += b` and the others are `=` with a binary or logical operator before it (`+` or `??`).
// - update: `++` and `--` (R16). Before their target they wait like a prefix; after it they apply at once,
//   binding tighter than anything but members and calls, so `-a.b++` is `-((a.b)++)`.
// `in`, `instanceof`, `typeof`, `void` and `delete` are words, so they arrive as keywords; the stage looks
// them up here. The comma, which binds loosest of all, is a punctuator (see SEQUENCE_PRECEDENCE).
export const OPERATORS = {
  assignment: {
    "=": 2,
    "+=": 2,
    "-=": 2,
    "*=": 2,
    "/=": 2,
    "%=": 2,
    "**=": 2,
    "<<=": 2,
    ">>=": 2,
    ">>>=": 2,
    "&=": 2,
    "|=": 2,
    "^=": 2,
    "&&=": 2,
    "||=": 2,
    "??=": 2,
  },
  binary: {
    "|": 5,
    "^": 6,
    "&": 7,
    "==": 8,
    "!=": 8,
    "===": 8,
    "!==": 8,
    "<": 9,
    ">": 9,
    "<=": 9,
    ">=": 9,
    "in": 9,
    "instanceof": 9,
    "<<": 10,
    ">>": 10,
    ">>>": 10,
    "+": 11,
    "-": 11,
    "*": 12,
    "/": 12,
    "%": 12,
    "**": 13,
  },
  logical: {
    "??": 3,
    "||": 3,
    "&&": 4,
  },
  prefix: {
    "!": 14,
    "+": 14,
    "-": 14,
    "~": 14,
    "typeof": 14,
    "void": 14,
    "delete": 14,
  },
  update: {
    "++": 14,
    "--": 14,
  },
} as const satisfies Record<string, Record<string, number>>;

// Binary operators that group right to left: `a ** b ** c` is `a ** (b ** c)`.
export const RIGHT_TO_LEFT = setOf(["**"]);

export const PUNCTUATORS = {
  "{": "openBrace",
  "}": "closeBrace",
  "[": "openBracket",
  "]": "closeBracket",
  ":": "colon",
  ",": "comma",
  ".": "dot",
  "?": "question",
  ";": "semicolon",
  ")": "closeParenthesis",
} as const satisfies Record<string, ScriptPunctuatorType>;

// Every symbol once, longest first, so `===` is found before `==` and `=`, `>>>=` before `>>>` and `>>`,
// and `!==` before `!`. The words are the lexer's keywords, so they're left out.
export const OPERATOR_SYMBOLS = [...new Set(Object.values(OPERATORS).flatMap(table => Object.keys(table)))]
  .filter(isScriptOperatorSymbol)
  .filter(symbol => !/^\w/.test(symbol))
  .sort((a, b) => b.length - a.length);

export function isScriptOperatorSymbol(symbol: string): symbol is ScriptOperatorSymbol {
  return Object.values(OPERATORS).some(table => Object.hasOwn(table, symbol));
}

export type ScriptOperatorKind = keyof typeof OPERATORS;

// The symbols of a kind: ScriptOperatorOf<"prefix"> is "!". Given several kinds, it covers all of
// them (the conditional type distributes over the union instead of keeping only shared keys).
export type ScriptOperatorOf<TKind extends ScriptOperatorKind> = TKind extends ScriptOperatorKind
  ? keyof (typeof OPERATORS)[TKind] & string
  : never;

export type ScriptAssignmentOperator = ScriptOperatorOf<"assignment">;

export type ScriptBinaryOperator = ScriptOperatorOf<"binary">;

export type ScriptLogicalOperator = ScriptOperatorOf<"logical">;

export type ScriptPrefixOperator = ScriptOperatorOf<"prefix">;

export type ScriptUpdateOperator = ScriptOperatorOf<"update">;

// Any operator symbol. The lexer only reads the symbol; the stage decides its kind from position,
// which is what will let `+` and `-` be both binary and prefix.
export type ScriptOperatorSymbol = ScriptOperatorOf<ScriptOperatorKind>;

export type ScriptPunctuatorSymbol = keyof typeof PUNCTUATORS;

// The conditional operator shares assignment's level, so `a = b ? c : d` assigns the whole conditional.
export const CONDITIONAL_PRECEDENCE = 2;

// The comma between expressions binds loosest of all, so `a = 1, b = 2` is two assignments.
export const SEQUENCE_PRECEDENCE = 1;

// A number as JavaScript writes it: decimal (`12`, `1.5`, `.5`, `1e3`, `1_000`), hex, binary or octal
// (`0xff`, `0b1010`, `0o17`), and BigInt with an `n` (`10n`). It can't run straight into a name (`1px`).
export const NUMBER_REGEX = /^(?:0[xX][\da-fA-F](?:_?[\da-fA-F])*n?|0[bB][01](?:_?[01])*n?|0[oO][0-7](?:_?[0-7])*n?|(?:\d(?:_?\d)*n|(?:\d(?:_?\d)*(?:\.(?:\d(?:_?\d)*)?)?|\.\d(?:_?\d)*)(?:[eE][+-]?\d(?:_?\d)*)?))(?![\w$])/;

// What a number token stands for: a BigInt for an `n` suffix, a number otherwise.
export function resolveScriptNumber(source: string): bigint | number {
  const digits = source.replaceAll("_", "");

  return digits.endsWith("n")
    ? BigInt(digits.slice(0, -1))
    : Number(digits);
}

export function isScriptOperator<TKind extends ScriptOperatorKind>(kind: TKind, symbol: string): symbol is ScriptOperatorOf<TKind> {
  return Object.hasOwn(OPERATORS[kind], symbol);
}

export function isScriptPunctuator(symbol: string): symbol is ScriptPunctuatorSymbol {
  return Object.hasOwn(PUNCTUATORS, symbol);
}

export function isScriptValueKeyword(word: string): word is keyof typeof VALUE_KEYWORDS {
  return Object.hasOwn(VALUE_KEYWORDS, word);
}

export function resolveScriptValueKeyword(word: keyof typeof VALUE_KEYWORDS) {
  return VALUE_KEYWORDS[word];
}

export function isScriptKeyword(word: string) {
  return isMember(KEYWORDS, word);
}

// The operator starting at `index`, taking the longest one that fits.
export function matchScriptOperator(source: string, index: number) {
  return OPERATOR_SYMBOLS.find(symbol => source.startsWith(symbol, index)) ?? null;
}

export function resolveScriptPunctuator(symbol: ScriptPunctuatorSymbol) {
  return PUNCTUATORS[symbol];
}

export function scriptOperatorPrecedence<TKind extends ScriptOperatorKind>(kind: TKind, symbol: ScriptOperatorOf<TKind>): number {
  const table: Readonly<Record<string, number>> = OPERATORS[kind];
  const precedence = table[symbol];

  if(precedence === undefined)
    throw new Error(`"${symbol}" isn't a ${kind} operator.`);

  return precedence;
}

// Whether the `(` at `index` opens an arrow function's parameters rather than a group. The two read
// the same until after the `)`, so this scans ahead to the matching `)`, skipping strings, template
// literals and nested brackets, and checks for a `=>` right after it.
export function opensArrowParameters(source: string, index: number) {
  let depth = 0;

  for(let position = index; position < source.length; position++) {
    const char = source.charAt(position);

    if(isMember(QUOTES, char)) {
      const end = scriptLiteralEnd(source, position);

      if(end < 0)
        return false;

      position = end - 1;
    } else if("([{".includes(char)) {
      depth++;
    } else if(")]}".includes(char)) {
      depth--;

      if(depth == 0)
        return /^\s*=>/.test(source.slice(position + 1));
    }
  }

  return false;
}

// Where the string or template literal starting at `index` ends (just past its closing quote), or -1 when
// it isn't closed. A template literal's `${…}` may hold anything, nested literals included.
export function scriptLiteralEnd(source: string, index: number): number {
  const quote = source.charAt(index);

  if(quote != "`") {
    const string = source.slice(index).match(/^(['"])(?:(?!\1)[^\\\n]|\\.)*\1/);

    return string ? index + string[0].length : -1;
  }

  for(let position = index + 1; position < source.length; position++) {
    const char = source.charAt(position);

    if(char == "\\") {
      position++;
    } else if(char == "`") {
      return position + 1;
    } else if(char == "$" && source.charAt(position + 1) == "{") {
      const close = closingBrace(source, position + 1);

      if(close < 0)
        return -1;

      position = close;
    }
  }

  return -1;
}

// The `}` that closes the `{` at `index`, skipping strings, template literals and nested braces; -1 when
// there's none.
export function closingBrace(source: string, index: number): number {
  let depth = 0;

  for(let position = index; position < source.length; position++) {
    const char = source.charAt(position);

    if(isMember(QUOTES, char)) {
      const end = scriptLiteralEnd(source, position);

      if(end < 0)
        return -1;

      position = end - 1;
    } else if(char == "{") {
      depth++;
    } else if(char == "}" && --depth == 0) {
      return position;
    }
  }

  return -1;
}

// What a string's escapes stand for: `\n` is a line break, `\x41` and `\u0041` are "A", and any other
// escaped character is itself (`\'` is `'`).
export function cookScriptString(raw: string) {
  return raw.replace(/\\(?:x[\da-fA-F]{2}|u\{[\da-fA-F]+\}|u[\da-fA-F]{4}|[\s\S])/g, sequence => {
    const body = sequence.slice(1);

    if(/^x/.test(body))
      return String.fromCharCode(parseInt(body.slice(1), 16));

    if(/^u\{/.test(body))
      return String.fromCodePoint(parseInt(body.slice(2, -1), 16));

    if(/^u./.test(body))
      return String.fromCharCode(parseInt(body.slice(1), 16));

    return ESCAPES[body] ?? body;
  });
}

// Whether a statement is an expression rather than `return`, a declaration, `if`, a block, or one of R16's
// statements (a loop, `break`, `continue`, `try`, `throw`).
export function isScriptExpression(statement: ScriptStatement): statement is ScriptNode {
  switch(statement.type) {
    case "block":
    case "break":
    case "continue":
    case "declaration":
    case "doWhile":
    case "for":
    case "forIn":
    case "forOf":
    case "if":
    case "labeled":
    case "return":
    case "switch":
    case "throw":
    case "try":
    case "while":
      return false;
    default:
      return true;
  }
}

// Builds the reader for a value's closing terminator ("}}" or the quote it opened with).
// It goes first in the list, so the terminator wins over every other reader.
export function terminatorReader(value: string): ScriptReader {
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

// The names a pattern binds, in order (R16): `{ a, b: [c], ...d }` binds a, c and d.
export function patternNames(target: ScriptPatternTarget | null): ScriptIdentifier[] {
  if(!target)
    return [];

  switch(target.type) {
    case "identifier":
      return [target];
    case "patternDefault":
      return patternNames(target.target);
    case "arrayPattern":
      return [...target.elements.flatMap(patternNames), ...patternNames(target.rest)];
    case "objectPattern":
      return [...target.properties.flatMap(property => patternNames(property.value)), ...patternNames(target.rest)];
  }
}

// Whether a member or call is part of an optional chain (`a?.b.c`), which can't be assigned to.
export function isOptionalChain(node: ScriptNode): boolean {
  switch(node.type) {
    case "member":
      return node.optional || isOptionalChain(node.object);
    case "call":
      return node.optional || isOptionalChain(node.callee);
    default:
      return false;
  }
}

// What's inside any brackets around a node: `((a.b))` is `a.b`.
export function unwrapGroups(node: ScriptNode): ScriptNode {
  return node.type == "group" ? unwrapGroups(node.expression) : node;
}

export function unexpectedToken(span: SourceSpan) {
  return new ParseError(`Unexpected "${span.source}"`, span.start)
}
