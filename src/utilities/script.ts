import type { ScriptPunctuatorType } from "#parser";

const KEYWORDS: ReadonlySet<string> = new Set([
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

// Binary operators and how tightly each binds: higher binds tighter. The numbers follow JavaScript's
// own precedence, so later operators slot in between (`+` is 11, `&&` is 4, `||` is 3).
const BINARY_OPERATORS = {
  "==": 8,
  "!=": 8,
  "===": 8,
  "!==": 8,
  "<": 9,
  ">": 9,
  "<=": 9,
  ">=": 9,
} as const satisfies Record<string, number>;

const PUNCTUATORS = {
  "{": "open_brace",
  "}": "close_brace",
  ":": "colon",
  ",": "comma",
  ".": "dot",
  "?": "question",
} as const satisfies Record<string, ScriptPunctuatorType>;

export type ScriptBinaryOperator = keyof typeof BINARY_OPERATORS;

export type ScriptPunctuatorSymbol = keyof typeof PUNCTUATORS;

// Longest first, so `===` is found before `==`, and `<=` before `<`.
const BINARY_OPERATOR_SYMBOLS = Object
  .keys(BINARY_OPERATORS)
  .filter(isScriptBinaryOperator)
  .sort((a, b) => b.length - a.length);

export function isScriptBinaryOperator(symbol: string): symbol is ScriptBinaryOperator {
  return Object.hasOwn(BINARY_OPERATORS, symbol);
}

export function isScriptPunctuator(symbol: string): symbol is ScriptPunctuatorSymbol {
  return Object.hasOwn(PUNCTUATORS, symbol);
}

export function isScriptKeyword(word: string) {
  return KEYWORDS.has(word);
}

// The binary operator starting at `index`, taking the longest one that fits.
export function matchScriptBinaryOperator(source: string, index: number) {
  return BINARY_OPERATOR_SYMBOLS.find(symbol => source.startsWith(symbol, index)) ?? null;
}

export function resolveScriptPunctuator(symbol: ScriptPunctuatorSymbol) {
  return PUNCTUATORS[symbol];
}

export function scriptOperatorPrecedence(symbol: ScriptBinaryOperator): number {
  return BINARY_OPERATORS[symbol];
}
