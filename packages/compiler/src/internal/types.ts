import { ParseError } from "@mana-js/parser";
import type { ScanToken, TypeDeclaration } from "#internal/scan";
import { tokenize } from "#internal/scan";

// Reads what a type-only macro's type says at runtime (F13, F15): a props type's props — each name,
// whether it's optional, and the constructors its type checks against — and an events type's names.
// Types are read as they're written, with the aliases and interfaces the file declares; a type from
// elsewhere (an import) has no runtime check, as Vue's has none.

// A type declared in the file, and the script it's in.
export interface ScopedType {
  declaration: TypeDeclaration;
  source: string;
  origin: number;
  // Whether it's at the module's top level (the plain `<script>`): a class there can be named at runtime.
  module: boolean;
}

export type TypeScope = ReadonlyMap<string, ScopedType>;

export interface TypeText {
  text: string;
  origin: number;
}

export interface PropOfType {
  name: string;
  optional: boolean;
  // What its value is checked against: `String`, `Array`, a class; null for no check.
  types: string[] | null;
}

// A type's tokens, each where it is in the file.
export function typeTokens(text: string, origin: number): ScanToken[] {
  return tokenize(text, origin).map(token => ({ ...token, start: origin + token.start, end: origin + token.end }));
}

// A type's tokens, between brackets and angle brackets, split where `separator` is at the top.
function split(tokens: readonly ScanToken[], separators: readonly string[]): ScanToken[][] {
  const parts: ScanToken[][] = [[]];
  let depth = 0;

  for(const token of tokens) {
    if(token.kind == "punctuator" && ["(", "[", "{", "<"].includes(token.text))
      depth++;
    else if(token.kind == "punctuator" && [")", "]", "}", ">"].includes(token.text))
      depth--;
    else if(token.kind == "punctuator" && (token.text == ">>" || token.text == ">>>"))
      depth -= token.text.length;

    if(depth == 0 && token.kind == "punctuator" && separators.includes(token.text))
      parts.push([]);
    else
      parts.at(-1)?.push(token);
  }

  return parts.filter(part => part.length);
}

// The index of the token closing the bracket (or angle bracket) at `index`.
function closing(tokens: readonly ScanToken[], index: number) {
  let depth = 0;

  for(let at = index; at < tokens.length; at++) {
    const text = tokens[at]?.text ?? "";

    if(["(", "[", "{", "<"].includes(text))
      depth++;
    else if([")", "]", "}", ">"].includes(text))
      depth--;
    else if(text == ">>" || text == ">>>")
      depth -= text.length;

    if(depth <= 0)
      return at;
  }

  return tokens.length - 1;
}

// The members of an object type's `{ … }`, split at `;`, `,` or a line break between two.
function members(tokens: readonly ScanToken[]): ScanToken[][] {
  const inner = tokens.slice(1, -1);
  const found: ScanToken[][] = [[]];
  let depth = 0;

  for(const token of inner) {
    const previous = found.at(-1)?.at(-1);

    if(depth == 0 && token.newline && previous && !["|", "&", ":", "=>", "(", "<", "?", ","].includes(previous.text))
      found.push([]);

    if(token.kind == "punctuator" && ["(", "[", "{", "<"].includes(token.text))
      depth++;
    else if(token.kind == "punctuator" && [")", "]", "}", ">"].includes(token.text))
      depth--;
    else if(token.kind == "punctuator" && (token.text == ">>" || token.text == ">>>"))
      depth -= token.text.length;

    if(depth == 0 && (token.text == ";" || token.text == ","))
      found.push([]);
    else
      found.at(-1)?.push(token);
  }

  return found.filter(member => member.length);
}

const BUILT_IN: Readonly<Record<string, string | null>> = {
  string: "String",
  number: "Number",
  boolean: "Boolean",
  true: "Boolean",
  false: "Boolean",
  bigint: "BigInt",
  symbol: "Symbol",
  object: "Object",
  Function: "Function",
  Date: "Date",
  Map: "Map",
  Set: "Set",
  WeakMap: "WeakMap",
  WeakSet: "WeakSet",
  RegExp: "RegExp",
  Promise: "Promise",
  Error: "Error",
  Array: "Array",
  ReadonlyArray: "Array",
  Record: "Object",
  Partial: "Object",
  Required: "Object",
  Readonly: "Object",
  Pick: "Object",
  Omit: "Object",
};

// What a value of this type is checked against at runtime: its constructors, each once, or null when
// some part of it can't be checked (`any`, an import, `keyof …`).
export function runtimeTypes(tokens: readonly ScanToken[], scope: TypeScope, seen: ReadonlySet<string> = new Set()): string[] | null {
  const found = new Set<string>();

  for(const part of split(tokens, ["|"])) {
    const types = memberTypes(part, scope, seen);

    if(types == null)
      return null;

    types.forEach(type => found.add(type));
  }

  return [...found];
}

function memberTypes(part: readonly ScanToken[], scope: TypeScope, seen: ReadonlySet<string>): string[] | null {
  let tokens = part;

  while(tokens[0]?.text == "readonly")
    tokens = tokens.slice(1);

  const first = tokens[0];
  const last = tokens.at(-1);

  if(!first || !last)
    return [];

  // An array (`Item[]`), a tuple, an object type, a function type, or one in parentheses.
  if(last.text == "]" && tokens.length > 1 && first.text != "[")
    return ["Array"];

  if(first.text == "[")
    return ["Array"];

  if(first.text == "{")
    return closing(tokens, 0) == tokens.length - 1 ? ["Object"] : null;

  if(tokens.some(token => token.text == "=>") && (first.text == "(" || first.text == "<" || first.text == "new"))
    return ["Function"];

  if(first.text == "(" && closing(tokens, 0) == tokens.length - 1)
    return runtimeTypes(tokens.slice(1, -1), scope, seen);

  if(first.kind == "string" || first.kind == "template")
    return ["String"];

  if(first.kind == "number" || (first.text == "-" && tokens[1]?.kind == "number"))
    return ["Number"];

  if(["null", "undefined", "void", "never"].includes(first.text) && tokens.length == 1)
    return [];

  if(first.kind != "name" || ["any", "unknown", "keyof", "typeof", "infer", "unique"].includes(first.text))
    return null;

  // A name, maybe with type arguments, and nothing after: built in, or declared in the file.
  const rest = tokens.slice(1);

  if(rest.length && !(rest[0]?.text == "<" && closing(rest, 0) == rest.length - 1))
    return null;

  const builtIn = BUILT_IN[first.text];

  if(builtIn !== undefined)
    return builtIn == null ? null : [builtIn];

  const declared = scope.get(first.text);

  if(!declared || seen.has(first.text))
    return null;

  const { declaration } = declared;

  switch(declaration.kind) {
    case "interface":
      return ["Object"];
    case "class":
      return declared.module ? [declaration.name] : null;
    case "enum":
      return null;
    case "alias":
      return declaration.body
        ? runtimeTypes(tokensOfBody(declared), scope, new Set([...seen, first.text]))
        : null;
  }
}

function tokensOfBody(declared: ScopedType) {
  const body = declared.declaration.body;

  return body ? typeTokens(declared.source.slice(body.start, body.end), declared.origin + body.start) : [];
}

const fail = (description: string, token: ScanToken | undefined, text: TypeText): never => {
  throw new ParseError(description, token ? token.start : text.origin);
};

// The props a `defineProps<…>()` type declares: an object type, an alias or interface declared in the file
// (with what it extends), `&` of those, and Partial<>, Required<> or Readonly<> of one.
export function propsOfType(type: TypeText, scope: TypeScope): PropOfType[] {
  const props = new Map<string, PropOfType>();

  for(const prop of objectMembers(typeTokens(type.text, type.origin), scope, type, "props", new Set()))
    props.set(prop.name, prop);

  return [...props.values()];
}

function objectMembers(tokens: readonly ScanToken[], scope: TypeScope, type: TypeText, what: string, seen: ReadonlySet<string>): PropOfType[] {
  const found: PropOfType[] = [];

  for(const part of split(tokens, ["&"])) {
    const first = part[0];

    if(first?.text == "{" && closing(part, 0) == part.length - 1) {
      found.push(...literalMembers(part, scope));
      continue;
    }

    const name = first?.kind == "name" ? first.text : null;
    const argument = part[1]?.text == "<" && closing(part, 1) == part.length - 1 ? part.slice(2, -1) : null;

    if(name && argument && ["Partial", "Required", "Readonly"].includes(name)) {
      found.push(...objectMembers(argument, scope, type, what, seen).map(prop => name == "Readonly" ? prop : { ...prop, optional: name == "Partial" }));
      continue;
    }

    const declared = name && (part.length == 1 || part[1]?.text == "<") ? scope.get(name) : null;

    if(!name || !declared || seen.has(name) || (declared.declaration.kind != "alias" && declared.declaration.kind != "interface")) {
      return fail(`Can't read the ${what} in "${part.map(token => token.text).join(" ")}": write them as an object type, or as a type or interface this file declares (an imported one can't be read), or declare them in the argument instead`, first, type);
    }

    const inner = new Set([...seen, name]);

    for(const parent of declared.declaration.extends) {
      found.push(...objectMembers(typeTokens(parent, declared.origin + declared.declaration.span.start), scope, type, what, inner));
    }

    found.push(...objectMembers(tokensOfBody(declared), scope, type, what, inner));
  }

  return found;
}

// An object type literal's properties and methods; index signatures and call signatures aren't props.
function literalMembers(tokens: readonly ScanToken[], scope: TypeScope): PropOfType[] {
  const found: PropOfType[] = [];

  for(let member of members(tokens)) {
    while(member[0]?.text == "readonly" && member.length > 2)
      member = member.slice(1);

    const key = member[0];

    if(!key || !["name", "string", "number"].includes(key.kind))
      continue;

    const name = key.kind == "string" ? key.text.slice(1, -1) : key.text;
    const optional = member[1]?.text == "?";
    const after = member[optional ? 2 : 1];

    if(after?.text == ":")
      found.push({ name, optional, types: runtimeTypes(member.slice(optional ? 3 : 2), scope) });
    else if(after?.text == "(" || after?.text == "<")
      found.push({ name, optional, types: ["Function"] });
  }

  return found;
}

// The events a `defineEmits<…>()` type declares: `{ close: []; save: [id: number] }`'s names, or the
// first parameter's string types in call signatures, `{ (event: "close"): void }`.
export function eventsOfType(type: TypeText, scope: TypeScope): string[] {
  const names = new Set<string>();

  for(const part of split(typeTokens(type.text, type.origin), ["&"])) {
    const first = part[0];
    const declared = first?.kind == "name" ? scope.get(first.text) : null;
    const body = first?.text == "{" && closing(part, 0) == part.length - 1
      ? part
      : declared && part.length == 1 && (declared.declaration.kind == "alias" || declared.declaration.kind == "interface") ? tokensOfBody(declared) : null;

    if(!body)
      return fail(`Can't read the events in "${part.map(token => token.text).join(" ")}": write them as an object type, or as a type or interface this file declares`, first, type);

    for(const member of members(body)) {
      const key = member[0];

      if(key?.text == "(") {
        // `(event: "a" | "b", …): void`: the first parameter's type, up to its comma or parenthesis.
        const colon = member.findIndex(token => token.text == ":");
        const close = closing(member, 0);
        const parameter = member.slice(colon + 1, close);
        const comma = split(parameter, [","])[0] ?? [];

        for(const option of split(comma, ["|"])) {
          if(option[0]?.kind == "string")
            names.add(option[0].text.slice(1, -1));
        }
      } else if(key && ["name", "string"].includes(key.kind)) {
        names.add(key.kind == "string" ? key.text.slice(1, -1) : key.text);
      }
    }
  }

  return [...names];
}
