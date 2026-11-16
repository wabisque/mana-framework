import { ParseError } from "@mana-js/parser";

// Reads a script's top level (F10): enough of JavaScript's and TypeScript's syntax to find what a
// `<script setup>` needs — its imports, the names it declares, and its macros — without a parser of
// either. Tokens are read as a JavaScript engine reads them (strings, template literals, regular
// expressions and comments are each one token or none); then only what's at the top level counts.

export interface ScanToken {
  kind: "name" | "number" | "punctuator" | "regex" | "string" | "template";
  text: string;
  start: number;
  end: number;
  // Whether a line break comes between this token and the one before.
  newline: boolean;
}

export interface ScanSpan {
  start: number;
  end: number;
}

export type MacroName = "defineEmits" | "defineExpose" | "defineModel" | "defineOptions" | "defineProps" | "withDefaults";

// A macro's call: the whole of it, its type argument (`defineProps<{ … }>()`), what's between its
// parentheses, and each argument there.
export interface MacroCall extends ScanSpan {
  name: MacroName;
  typeArgument: ScanSpan | null;
  argument: ScanSpan;
  arguments: ScanSpan[];
}

// A type the script declares (F13): an alias's type, an interface's body and what it extends; and the
// classes and enums, which are types too. What the compiler reads a type-only declaration through.
export interface TypeDeclaration {
  name: string;
  kind: "alias" | "class" | "enum" | "interface";
  // An alias's type, or an interface's `{ … }`; null for a class or an enum.
  body: ScanSpan | null;
  // The interfaces an interface extends, as written.
  extends: string[];
  // The whole declaration, for moving it.
  span: ScanSpan;
}

export interface TopLevel {
  // The values it declares, in order: what a template may use.
  names: string[];
  // Each import declaration, whole, its `;` included.
  imports: ScanSpan[];
  // Its macros' calls, by name: each may be called once, but defineModel(), once per model.
  macros: Map<MacroName, MacroCall>;
  models: MacroCall[];
  // The types it declares, by name; the aliases' and interfaces' declarations among them move out of a
  // `<script setup>` to the module's top level (F13).
  types: Map<string, TypeDeclaration>;
  // Where `export default` is, if it's there.
  exportDefault: number | null;
}

export interface ScanOptions {
  // Where the script starts in its file, so a mistake is placed in the file.
  origin: number;
  // Whether it's a `<script setup>`: one may call macros, and mustn't export; a plain one the reverse.
  setup: boolean;
}

const MACROS = ["defineEmits", "defineExpose", "defineModel", "defineOptions", "defineProps", "withDefaults"];

// After these words an expression starts, so a `/` begins a regular expression rather than dividing.
const BEFORE_EXPRESSION = new Set(["await", "case", "delete", "do", "else", "extends", "in", "instanceof", "new", "of", "return", "throw", "typeof", "void", "yield"]);

// Words that, starting a line, still continue the expression before it.
const CONTINUING = new Set(["as", "in", "instanceof", "satisfies"]);

const PUNCTUATORS = [
  ">>>=", "...", "===", "!==", "**=", "<<=", ">>=", ">>>", "&&=", "||=", "??=",
  "=>", "==", "!=", "<=", ">=", "&&", "||", "??", "?.", "++", "--", "+=", "-=", "*=", "/=", "%=", "&=", "|=", "^=", "**", "<<", ">>",
];

const NAME_START = /[\p{ID_Start}$_]/u;
const NAME_PART = /[\p{ID_Continue}$\u200C\u200D]/u;
const NUMBER = /0[xXbBoO][\da-fA-F_]+n?|(?:\d[\d_]*\.?[\d_]*|\.\d[\d_]*)(?:[eE][+-]?\d[\d_]*)?n?/y;

function isMacro(name: string): name is MacroName {
  return MACROS.includes(name);
}

// Splits a script into its tokens, without its comments.
export function tokenize(source: string, origin: number): ScanToken[] {
  const tokens: ScanToken[] = [];
  let index = 0;
  let newline = false;

  const fail = (description: string, at: number): never => {
    throw new ParseError(description, origin + at);
  };

  const push = (kind: ScanToken["kind"], start: number, end: number) => {
    tokens.push({ kind, text: source.slice(start, end), start, end, newline });
    newline = false;
    index = end;
  };

  while(index < source.length) {
    const char = source.charAt(index);
    const next = source.charAt(index + 1);

    if(char == "\n" || char == "\r" || char == "\u2028" || char == "\u2029") {
      newline = true;
      index++;
    } else if(/\s/.test(char)) {
      index++;
    } else if(char == "/" && next == "/") {
      const end = source.slice(index).search(/[\n\r\u2028\u2029]/);

      index = end < 0 ? source.length : index + end;
    } else if(char == "/" && next == "*") {
      const end = source.indexOf("*/", index + 2);

      if(end < 0)
        fail("The comment is never closed", index);

      newline ||= /[\n\r\u2028\u2029]/.test(source.slice(index, end));
      index = end + 2;
    } else if(NAME_START.test(char) || (char == "#" && NAME_START.test(next))) {
      let end = index + 1;

      while(end < source.length && NAME_PART.test(source.charAt(end)))
        end++;

      push("name", index, end);
    } else if(/\d/.test(char) || (char == "." && /\d/.test(next))) {
      NUMBER.lastIndex = index;
      NUMBER.exec(source);
      push("number", index, Math.max(NUMBER.lastIndex, index + 1));
    } else if(char == "'" || char == "\"") {
      push("string", index, skipString(source, index, fail));
    } else if(char == "`") {
      push("template", index, skipTemplate(source, index, fail));
    } else if(char == "/" && startsRegex(tokens.at(-1))) {
      push("regex", index, skipRegex(source, index, fail));
    } else {
      const punctuator = PUNCTUATORS.find(candidate => source.startsWith(candidate, index)) ?? char;

      push("punctuator", index, index + punctuator.length);
    }
  }

  return tokens;
}

// Whether a `/` after this token begins a regular expression.
function startsRegex(previous: ScanToken | undefined) {
  if(!previous)
    return true;

  if(previous.kind == "name")
    return BEFORE_EXPRESSION.has(previous.text);

  if(previous.kind == "punctuator")
    return ![")", "]", "}", "++", "--"].includes(previous.text);

  return false;
}

type Fail = (description: string, at: number) => never;

function skipString(source: string, start: number, fail: Fail) {
  const quote = source.charAt(start);

  for(let index = start + 1; index < source.length; index++) {
    const char = source.charAt(index);

    if(char == "\\")
      index++;
    else if(char == quote)
      return index + 1;
    else if(char == "\n" || char == "\r")
      break;
  }

  return fail("The string is never closed", start);
}

function skipTemplate(source: string, start: number, fail: Fail): number {
  for(let index = start + 1; index < source.length; index++) {
    const char = source.charAt(index);

    if(char == "\\")
      index++;
    else if(char == "`")
      return index + 1;
    else if(char == "$" && source.charAt(index + 1) == "{")
      index = skipCode(source, index + 2, fail) - 1;
  }

  return fail("The template literal is never closed", start);
}

// Code inside a template literal's `${ }`, up to the `}` that closes it; where that `}` ends.
function skipCode(source: string, start: number, fail: Fail): number {
  let depth = 0;

  for(let index = start; index < source.length; index++) {
    const char = source.charAt(index);

    if(char == "'" || char == "\"")
      index = skipString(source, index, fail) - 1;
    else if(char == "`")
      index = skipTemplate(source, index, fail) - 1;
    else if(char == "/" && source.charAt(index + 1) == "*")
      index = Math.max(source.indexOf("*/", index + 2) + 1, index);
    else if(char == "{")
      depth++;
    else if(char == "}" && depth == 0)
      return index + 1;
    else if(char == "}")
      depth--;
  }

  return fail("The template literal's ${ is never closed", start - 2);
}

function skipRegex(source: string, start: number, fail: Fail) {
  let inClass = false;

  for(let index = start + 1; index < source.length; index++) {
    const char = source.charAt(index);

    if(char == "\\") {
      index++;
    } else if(char == "[") {
      inClass = true;
    } else if(char == "]") {
      inClass = false;
    } else if(char == "/" && !inClass) {
      let end = index + 1;

      while(end < source.length && NAME_PART.test(source.charAt(end)))
        end++;

      return end;
    } else if(char == "\n" || char == "\r") {
      break;
    }
  }

  return fail("The regular expression is never closed", start);
}

// What a script declares and imports at its top level, and its macros.
export function scanTopLevel(source: string, options: ScanOptions): TopLevel {
  const tokens = tokenize(source, options.origin);
  const found: TopLevel = {
    names: [],
    imports: [],
    macros: new Map(),
    models: [],
    types: new Map(),
    exportDefault: null,
  };
  const fail = (description: string, at: number): never => {
    throw new ParseError(description, options.origin + at);
  };
  const reader = new TokenReader(tokens);
  // The brackets open here, each with the name it follows, if any: a call's (`withDefaults(`).
  const closers: { text: string; owner: string | null }[] = [];

  for(let index = 0; index < tokens.length; index++) {
    const token = tokens[index];

    if(!token)
      break;

    if(token.kind == "punctuator" && ["(", "[", "{"].includes(token.text)) {
      const before = tokens[index - 1];

      closers.push({
        text: token.text == "(" ? ")" : token.text == "[" ? "]" : "}",
        owner: token.text == "(" && before?.kind == "name" ? before.text : null,
      });
      continue;
    }

    if(token.kind == "punctuator" && [")", "]", "}"].includes(token.text)) {
      if(closers.pop()?.text != token.text)
        fail(`Unexpected "${token.text}"`, token.start);

      continue;
    }

    if(token.kind != "name")
      continue;

    const previous = tokens[index - 1];
    const following = tokens[index + 1];

    if(isMacro(token.text) && following?.kind == "punctuator" && ["(", "<"].includes(following.text) && !["function", ".", "?."].includes(previous?.text ?? "")) {
      if(!options.setup)
        fail(`${token.text}() only works in <script setup>`, token.start);

      // withDefaults()'s first argument is defineProps<…>()'s call (F13).
      const defaulted = token.text == "defineProps" && closers.length == 1 && closers[0]?.owner == "withDefaults" && previous?.text == "(";

      if(closers.length && !defaulted)
        fail(`${token.text}() only works at the top of <script setup>, not inside a function, block or expression`, token.start);

      if(token.text != "defineModel" && found.macros.has(token.text))
        fail(`${token.text}() is called twice`, token.start);

      let open = index + 1;
      let typeArgument: ScanSpan | null = null;

      if(following.text == "<") {
        const angle = reader.closingAngle(index + 1);

        if(!angle)
          fail(`${token.text}<'s type is never closed`, following.start);
        else {
          typeArgument = { start: following.end, end: angle.end };
          open = angle.index + 1;
        }
      }

      const opening = tokens[open];
      const closing = tokens[reader.closing(open)];

      if(opening?.text != "(" || closing?.text != ")")
        fail(`${token.text}( is never closed`, following.start);
      else {
        const call = {
          name: token.text,
          start: token.start,
          end: closing.end,
          typeArgument,
          argument: { start: opening.end, end: closing.start },
          arguments: reader.arguments(open),
        };

        if(token.text == "defineModel")
          found.models.push(call);
        else
          found.macros.set(token.text, call);
      }

      continue;
    }

    if(closers.length || !startsStatement(tokens, index))
      continue;

    declaration(reader, index, found, options, fail);
  }

  const unclosed = closers.at(-1)?.text;

  if(unclosed)
    fail(`A "${unclosed == ")" ? "(" : unclosed == "]" ? "[" : "{"}" is never closed`, source.length);

  return found;
}

// Whether the token at `index` begins a statement: the first, or after a `;` or a `}`, or on a new line
// after something that can end one.
function startsStatement(tokens: readonly ScanToken[], index: number) {
  const token = tokens[index];
  const previous = tokens[index - 1];

  if(!token || !previous)
    return true;

  if(previous.kind == "punctuator" && (previous.text == ";" || previous.text == "}"))
    return true;

  return token.newline && endsExpression(previous) && !CONTINUING.has(token.text);
}

function endsExpression(token: ScanToken) {
  if(token.kind == "punctuator")
    return [")", "]", "}", "++", "--"].includes(token.text);

  return true;
}

// What a statement at the top level declares, or imports.
function declaration(reader: TokenReader, index: number, found: TopLevel, options: ScanOptions, fail: Fail) {
  const token = reader.at(index);
  const next = reader.at(index + 1);

  if(!token)
    return;

  switch(token.text) {
    case "import":
      if(next && next.text != "(" && next.text != ".")
        found.imports.push(importDeclaration(reader, index, found.names));
      return;
    case "export":
      if(options.setup)
        fail("<script setup> can't export: put what the file exports in a plain <script> beside it", token.start);

      if(next?.text == "default")
        found.exportDefault = token.start;
      else if(next?.kind == "name" && next.text != "declare")
        declaration(reader, index + 1, found, options, fail);
      return;
    case "type":
      if(next?.kind == "name" && (reader.text(index + 2) == "=" || reader.text(index + 2) == "<"))
        typeAlias(reader, index, found.types);
      return;
    case "interface":
      if(next?.kind == "name")
        interfaceDeclaration(reader, index, found.types);
      return;
    case "const":
      if(next?.text == "enum")
        declaration(reader, index + 1, found, options, fail);
      else
        declarators(reader, index + 1, found.names);
      return;
    case "let":
    case "var":
      if(next && (next.kind == "name" || next.text == "{" || next.text == "["))
        declarators(reader, index + 1, found.names);
      return;
    case "async":
      if(next?.text == "function" && !next.newline)
        declaration(reader, index + 1, found, options, fail);
      return;
    case "abstract":
      if(next?.text == "class")
        declaration(reader, index + 1, found, options, fail);
      return;
    case "function": {
      const name = next?.text == "*" ? reader.at(index + 2) : next;

      if(name?.kind == "name")
        found.names.push(name.text);
      return;
    }
    case "class":
    case "enum":
      if(next?.kind == "name" && next.text != "extends" && next.text != "implements") {
        found.names.push(next.text);
        found.types.set(next.text, {
          name: next.text,
          kind: token.text == "class" ? "class" : "enum",
          body: null,
          extends: [],
          span: { start: token.start, end: token.end },
        });
      }
      return;
  }
}

// `type Name<…> = …;`: its type, and the whole declaration.
function typeAlias(reader: TokenReader, index: number, types: Map<string, TypeDeclaration>) {
  const name = reader.text(index + 1);
  let at = index + 2;

  if(reader.text(at) == "<")
    at = (reader.closingAngle(at)?.index ?? at) + 1;

  if(reader.text(at) != "=")
    return;

  const end = reader.skip(at + 1, true, [";"]);
  const first = reader.at(at + 1);
  const last = reader.at(end - 1);
  const semicolon = reader.text(end) == ";" ? reader.at(end) : null;

  if(!first || !last)
    return;

  types.set(name, {
    name,
    kind: "alias",
    body: { start: first.start, end: last.end },
    extends: [],
    span: { start: reader.at(index)?.start ?? first.start, end: (semicolon ?? last).end },
  });
}

// `interface Name<…> extends A, B { … }`: its body, what it extends, and the whole declaration.
function interfaceDeclaration(reader: TokenReader, index: number, types: Map<string, TypeDeclaration>) {
  const name = reader.text(index + 1);
  let at = index + 2;

  if(reader.text(at) == "<")
    at = (reader.closingAngle(at)?.index ?? at) + 1;

  const extended: string[] = [];

  if(reader.text(at) == "extends") {
    at++;

    while(at < reader.length && reader.text(at) != "{") {
      let parent = "";

      while(at < reader.length && reader.text(at) != "," && reader.text(at) != "{") {
        if(reader.text(at) == "<")
          at = (reader.closingAngle(at)?.index ?? at) + 1;
        else
          parent += reader.text(at++);
      }

      extended.push(parent);

      if(reader.text(at) == ",")
        at++;
    }
  }

  const open = reader.at(at);
  const close = reader.at(reader.closing(at));

  if(open?.text != "{" || close?.text != "}")
    return;

  types.set(name, {
    name,
    kind: "interface",
    body: { start: open.start, end: close.end },
    extends: extended,
    span: { start: reader.at(index)?.start ?? open.start, end: close.end },
  });
}

// An import declaration's span, and the values it binds (not its types).
function importDeclaration(reader: TokenReader, index: number, names: string[]): ScanSpan {
  const start = reader.at(index)?.start ?? 0;
  let at = index + 1;
  let typeOnly = false;

  if(reader.text(at) == "type" && reader.text(at + 1) != "," && reader.text(at + 1) != "from") {
    typeOnly = true;
    at++;
  }

  // `import x = require("y")`, TypeScript's older form.
  if(reader.kind(at) == "name" && reader.text(at + 1) == "=") {
    if(!typeOnly)
      names.push(reader.text(at));

    return { start, end: reader.lineEnd(at) };
  }

  if(reader.kind(at) == "name" && reader.text(at) != "from") {
    if(!typeOnly)
      names.push(reader.text(at));

    at++;

    if(reader.text(at) == ",")
      at++;
  }

  if(reader.text(at) == "*" && reader.text(at + 1) == "as") {
    if(!typeOnly)
      names.push(reader.text(at + 2));

    at += 3;
  } else if(reader.text(at) == "{") {
    const close = reader.closing(at);
    let specifier: string[] = [];

    for(let inner = at + 1; inner <= close; inner++) {
      const text = reader.text(inner);

      if(text == "," || inner == close) {
        const local = specifier.at(-1);
        const isType = specifier[0] == "type" && specifier.length > 1 && !(specifier.length == 3 && specifier[1] == "as");

        if(local && !typeOnly && !isType)
          names.push(local);

        specifier = [];
      } else {
        specifier.push(text);
      }
    }

    at = close + 1;
  }

  return { start, end: reader.statementEnd(at) };
}

// The names a `const`, `let` or `var` declares: each declarator's, a pattern's every name.
function declarators(reader: TokenReader, index: number, names: string[]) {
  let at = index;

  for(;;) {
    at = pattern(reader, at, names);

    if(reader.text(at) == "!")
      at++;

    if(reader.text(at) == ":")
      at = reader.skip(at + 1, true, ["=", ",", ";"]);

    if(reader.text(at) == "=")
      at = reader.skip(at + 1, false, [",", ";"]);

    if(reader.text(at) != ",")
      return;

    at++;
  }
}

// A binding target: a name, or an object or array pattern. Where it ends.
function pattern(reader: TokenReader, index: number, names: string[]): number {
  const text = reader.text(index);

  if(text == "{" || text == "[") {
    const close = reader.closing(index);
    let at = index + 1;

    while(at < close) {
      const part = reader.text(at);

      if(part == ",") {
        at++;
      } else if(part == "...") {
        at = pattern(reader, at + 1, names);
      } else if(text == "{" && reader.text(at + 1) == ":") {
        at = pattern(reader, at + 2, names);
      } else if(text == "{" && part == "[") {
        // A computed key: `[key]: target`.
        at = pattern(reader, reader.closing(at) + 2, names);
      } else {
        at = pattern(reader, at, names);
      }

      if(reader.text(at) == "=")
        at = reader.skip(at + 1, false, [","], close);
    }

    return close + 1;
  }

  if(reader.kind(index) == "name")
    names.push(text);

  return index + 1;
}

// Moves through tokens by index, matching brackets.
class TokenReader {
  private readonly tokens;

  constructor(tokens: readonly ScanToken[]) {
    this.tokens = tokens;
  }

  at(index: number) {
    return this.tokens[index] ?? null;
  }

  text(index: number) {
    return this.tokens[index]?.text ?? "";
  }

  kind(index: number) {
    return this.tokens[index]?.kind ?? null;
  }

  get length() {
    return this.tokens.length;
  }

  // The `>` closing the `<` at `index` (part of a `>>` or `>>>` maybe): its token's index, and where it ends.
  closingAngle(index: number): { index: number; end: number } | null {
    let depth = 0;

    for(let at = index; at < this.tokens.length; at++) {
      const token = this.tokens[at];

      if(!token)
        break;

      if(token.kind == "punctuator" && ["(", "[", "{"].includes(token.text)) {
        at = this.closing(at);
        continue;
      }

      if(token.text == "<") {
        depth++;
      } else if([">", ">>", ">>>"].includes(token.text)) {
        if(depth <= token.text.length)
          return { index: at, end: token.start + depth - 1 };

        depth -= token.text.length;
      }
    }

    return null;
  }

  // The arguments between the parentheses at `index` and the one closing them, split at their commas.
  arguments(index: number): ScanSpan[] {
    const close = this.closing(index);
    const spans: ScanSpan[] = [];
    let start = index + 1;

    for(let at = index + 1; at <= close; at++) {
      const text = this.text(at);

      if(this.kind(at) == "punctuator" && ["(", "[", "{"].includes(text)) {
        at = this.closing(at);
        continue;
      }

      if(at == close || text == ",") {
        const first = this.tokens[start];
        const last = this.tokens[at - 1];

        if(first && last && at > start)
          spans.push({ start: first.start, end: last.end });

        start = at + 1;
      }
    }

    return spans;
  }

  // The index of the bracket closing the one at `index`, or the last token's if there's none.
  closing(index: number) {
    const closers: string[] = [];

    for(let at = index; at < this.tokens.length; at++) {
      const text = this.text(at);

      if(this.kind(at) != "punctuator")
        continue;

      if(text == "(" || text == "[" || text == "{")
        closers.push(text == "(" ? ")" : text == "[" ? "]" : "}");
      else if((text == ")" || text == "]" || text == "}") && closers.pop() == text && !closers.length)
        return at;
    }

    return this.tokens.length - 1;
  }

  // From `index`, past brackets (and, in a type, angle brackets), to the first of `stops` outside them, a
  // statement's end, or `limit`: the index it stops at.
  skip(index: number, type: boolean, stops: readonly string[], limit = this.tokens.length) {
    let angles = 0;
    let at = index;

    while(at < limit) {
      const token = this.tokens[at];
      const previous = this.tokens[at - 1];

      if(!token)
        break;

      if(angles == 0 && stops.includes(token.text) && token.kind == "punctuator")
        return at;

      if(at > index && angles == 0 && previous && token.newline && endsExpression(previous) && startsLine(token))
        return at;

      if(token.kind == "punctuator" && ["(", "[", "{"].includes(token.text)) {
        at = this.closing(at) + 1;
        continue;
      }

      // A generic's angle brackets: always, in a type; in an expression, a `<` right after a name (`new
      // Map<string, number>()`), where a comparison would have a space.
      if(token.text == "<" && (type || (previous?.kind == "name" && previous.end == token.start)))
        angles++;
      else if(angles > 0 && [">", ">>", ">>>"].includes(token.text))
        angles = Math.max(0, angles - token.text.length);

      at++;
    }

    return at;
  }

  // Where a statement that ends at a `;` or a line's end, from `index`, ends.
  lineEnd(index: number) {
    let at = index;

    while(at + 1 < this.tokens.length && this.text(at) != ";" && !this.tokens[at + 1]?.newline)
      at++;

    return this.tokens[at]?.end ?? 0;
  }

  // Past a statement whose last part starts at `index`: its `with { … }`, and its `;` if it has one.
  statementEnd(index: number) {
    let at = index;

    // The module's specifier (`from "x"`, or the string after `import`).
    while(at < this.tokens.length && this.kind(at) != "string")
      at++;

    let end = this.tokens[at]?.end ?? this.tokens.at(-1)?.end ?? 0;

    if((this.text(at + 1) == "with" || this.text(at + 1) == "assert") && this.text(at + 2) == "{") {
      at = this.closing(at + 2);
      end = this.tokens[at]?.end ?? end;
    }

    if(this.text(at + 1) == ";")
      end = this.tokens[at + 1]?.end ?? end;

    return end;
  }
}

// Whether a token on a new line begins one: what can't continue an expression.
function startsLine(token: ScanToken) {
  if(token.kind == "name")
    return !CONTINUING.has(token.text);

  if(token.kind == "punctuator")
    return ["{", "++", "--", "!", "~", "@"].includes(token.text);

  return token.kind != "template";
}
