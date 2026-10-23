import type { ScriptLiteral, ScriptPunctuatorType } from "#parser";

const ESCAPES: Readonly<Record<string, string>> = {
  "0": "\0",
  b: "\b",
  f: "\f",
  n: "\n",
  r: "\r",
  t: "\t",
  v: "\v",
};

export const KEYWORDS: ReadonlySet<string> = new Set([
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
// JavaScript's own, so later operators slot in between (`&&` is 4, `||` is 3, `*` is 12).
// - binary: groups left to right, `a === b === c` is `(a === b) === c`.
// - prefix: binds tighter than any binary operator, but looser than member access: `!a.b` is `!(a.b)`.
// - assignment: binds loosest and groups right to left, `a = b = c` is `a = (b = c)`.
export const OPERATORS = {
  assignment: {
    "=": 2,
  },
  binary: {
    "==": 8,
    "!=": 8,
    "===": 8,
    "!==": 8,
    "<": 9,
    ">": 9,
    "<=": 9,
    ">=": 9,
    "+": 11,
  },
  prefix: {
    "!": 14,
  },
} as const satisfies Record<string, Record<string, number>>;

export const PUNCTUATORS = {
  "{": "open_brace",
  "}": "close_brace",
  ":": "colon",
  ",": "comma",
  ".": "dot",
  "?": "question",
  ";": "semicolon",
  ")": "close_parenthesis",
} as const satisfies Record<string, ScriptPunctuatorType>;

// Every symbol once, longest first, so `===` is found before `==` and `=`, and `!==` before `!`.
export const OPERATOR_SYMBOLS = [...new Set(Object.values(OPERATORS).flatMap(table => Object.keys(table)))]
  .filter(isScriptOperatorSymbol)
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

export type ScriptPrefixOperator = ScriptOperatorOf<"prefix">;

// Any operator symbol. The lexer only reads the symbol; the stage decides its kind from position,
// which is what will let `+` and `-` be both binary and prefix.
export type ScriptOperatorSymbol = ScriptOperatorOf<ScriptOperatorKind>;

export type ScriptPunctuatorSymbol = keyof typeof PUNCTUATORS;

// The conditional operator shares assignment's level, so `a = b ? c : d` assigns the whole conditional.
export const CONDITIONAL_PRECEDENCE = 2;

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
  return KEYWORDS.has(word);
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
// the same until after the `)`, so this scans ahead to the matching `)`, skipping strings and nested
// brackets, and checks for a `=>` right after it.
export function opensArrowParameters(source: string, index: number) {
  let depth = 0;

  for(let position = index; position < source.length; position++) {
    const char = source.charAt(position);

    if(char == "'" || char == '"') {
      const string = source.slice(position).match(/^(['"])(?:(?!\1)[^\\\n]|\\.)*\1/);

      if(!string)
        return false;

      position += string[0].length - 1;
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
