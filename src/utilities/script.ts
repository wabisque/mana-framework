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

const PUNCTUATORS = {
  "{": "open_brace",
  "}": "close_brace",
  ":": "colon",
  ",": "comma",
  ".": "dot",
  "?": "question",
} as const satisfies Record<string, ScriptPunctuatorType>;

export type ScriptPunctuatorSymbol = keyof typeof PUNCTUATORS;

export function isScriptPunctuator(symbol: string): symbol is ScriptPunctuatorSymbol {
  return Object.hasOwn(PUNCTUATORS, symbol);
}

export function isScriptKeyword(word: string) {
  return KEYWORDS.has(word);
}

export function resolveScriptPunctuator(symbol: ScriptPunctuatorSymbol) {
  return PUNCTUATORS[symbol];
}
