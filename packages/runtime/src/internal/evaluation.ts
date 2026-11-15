import type { SourceSpan } from "@mana-js/parser";
import type { ScriptBinaryOperator, ScriptPrefixOperator } from "@mana-js/parser/internal/script";
import { batch, untrack } from "@mana-js/reactivity/internal/tracking";
import { unreachable } from "@mana-js/shared";

// The globals a template may use. Anything else outside the component's bindings is undefined, as in
// Vue: templates see what setup() hands them, not the whole window.
export const GLOBALS: Readonly<Record<string, unknown>> = {
  Array,
  BigInt,
  Boolean,
  Date,
  Error,
  Infinity,
  Intl,
  JSON,
  Map,
  Math,
  NaN,
  Number,
  Object,
  RegExp,
  Set,
  String,
  Symbol,
  console,
  decodeURI,
  decodeURIComponent,
  encodeURI,
  encodeURIComponent,
  isFinite,
  isNaN,
  parseFloat,
  parseInt,
  undefined,
};

// A binary operator applied the way JavaScript applies it. `+`, the arithmetic, the bitwise operators and
// the comparisons first turn objects into primitives; then `+` joins text if either side is a string and
// adds numbers otherwise, and the comparisons compare text if both sides are strings and numbers otherwise.
export function evaluateBinary(operator: ScriptBinaryOperator, left: unknown, right: unknown): unknown {
  switch(operator) {
    case "==":
      return left == right;
    case "!=":
      return left != right;
    case "===":
      return left === right;
    case "!==":
      return left !== right;
    // `key in object`: a property of it or of its prototypes. Through a reactive object, it's tracked.
    case "in":
      if((typeof right != "object" || right == null) && typeof right != "function")
        throw new TypeError(`Can't use "in" to look for ${String(left)} in ${String(right)}.`);

      return Reflect.has(right, toPropertyKey(left));
    case "instanceof":
      if(typeof right != "function")
        throw new TypeError("The right side of \"instanceof\" isn't a class or function.");

      return left instanceof right;
  }

  const a = toPrimitive(left);
  const b = toPrimitive(right);

  switch(operator) {
    case "+":
      if(typeof a == "string" || typeof b == "string")
        return String(a) + String(b);

      if(typeof a == "bigint" && typeof b == "bigint")
        return a + b;

      return Number(assertNotBigInt(a)) + Number(assertNotBigInt(b));
    case "-":
    case "*":
    case "/":
    case "%":
    case "**":
      return arithmetic(operator, a, b);
    case "<":
      return typeof a == "string" && typeof b == "string" ? a < b : Number(a) < Number(b);
    case ">":
      return typeof a == "string" && typeof b == "string" ? a > b : Number(a) > Number(b);
    case "<=":
      return typeof a == "string" && typeof b == "string" ? a <= b : Number(a) <= Number(b);
    case ">=":
      return typeof a == "string" && typeof b == "string" ? a >= b : Number(a) >= Number(b);
    case "&":
    case "|":
    case "^":
    case "<<":
    case ">>":
    case ">>>":
      return bitwise(operator, a, b);
    default:
      return unreachable(operator);
  }
}

// A prefix operator applied the way JavaScript applies it: `+` and `-` turn the value into a number (a
// BigInt stays one for `-`, and `+` refuses it, as in JavaScript).
// `delete` works on a property, not a value, so the evaluator applies it itself.
export function evaluateUnary(operator: Exclude<ScriptPrefixOperator, "delete">, argument: unknown): unknown {
  switch(operator) {
    case "!":
      return !argument;
    case "typeof":
      return typeof argument;
    case "void":
      return undefined;
  }

  const value = toPrimitive(argument);

  switch(operator) {
    case "+":
      return Number(assertNotBigInt(value));
    case "-":
      return typeof value == "bigint" ? -value : -Number(value);
    case "~":
      return typeof value == "bigint" ? ~value : ~Number(value);
    default:
      return unreachable(operator);
  }
}

// What m-for loops over, as each row's alias values (R7), as in Vue: an array gives (item, index); a Map
// (value, key, index); a Set, a string or any other iterable (item, index); a number n the rows 1 to n,
// with (n, index); a plain object (value, key, index). null and undefined give no rows. Looping over a
// reactive array, Map or Set reads all of it, so whoever loops hears about every change.
export function iterationEntries(value: unknown): unknown[][] {
  if(value == null)
    return [];

  if(typeof value == "number")
    return Array.from({ length: Math.max(0, Math.floor(value)) }, (_, index) => [index + 1, index]);

  if(typeof value == "string" || Array.isArray(value))
    return Array.from(value, (item: unknown, index) => [item, index]);

  if(value instanceof Map)
    return Array.from(value, ([key, item]: [unknown, unknown], index) => [item, key, index]);

  if(isIterable(value))
    return Array.from(value, (item, index) => [item, index]);

  if(typeof value == "object")
    return Object.keys(value).map((key, index) => [Reflect.get(value, key), key, index]);

  throw new TypeError(`Can't loop over ${typeof value} ${String(value)}.`);
}

// What `for…of` and an array pattern go through (R16): the value as something to iterate, read lazily as in
// JavaScript, so a loop that stops early stops reading. A value that can't be iterated throws, naming the
// code that gave it.
export function iterableOf(value: unknown, node: SourceSpan): Iterable<unknown> {
  if(typeof value == "string" || isIterable(value))
    return value;

  throw new TypeError(`${node.source.trim()} isn't iterable (at ${node.start}).`);
}

// The keys `for…in` goes through (R16): the value's enumerable string keys, inherited ones included, as in
// JavaScript; none for null and undefined.
export function enumerableKeys(value: unknown): string[] {
  const keys: string[] = [];

  if(value == null)
    return keys;

  for(const key in Object(value))
    keys.push(key);

  return keys;
}

// The items `...value` adds to an array or a call's arguments (R16): everything iterating it gives.
export function spreadItems(value: unknown, node: SourceSpan): unknown[] {
  return [...iterableOf(value, node)];
}

// `{ ...value }` (R16): copies the value's own enumerable properties, symbols included, onto `target`, as
// JavaScript does; null and undefined copy nothing.
export function spreadProperties(target: object, value: unknown) {
  if(value == null)
    return;

  const source: object = Object(value);

  for(const key of Reflect.ownKeys(source)) {
    if(Object.prototype.propertyIsEnumerable.call(source, key))
      Object.defineProperty(target, key, { value: Reflect.get(source, key), writable: true, enumerable: true, configurable: true });
  }
}

// A value as `++` and `--` see it (R16): a BigInt stays one, anything else becomes a number.
export function toNumeric(value: unknown): bigint | number {
  const primitive = toPrimitive(value);

  return typeof primitive == "bigint" ? primitive : Number(primitive);
}

function isIterable(value: unknown): value is Iterable<unknown> {
  return typeof value == "object" && value != null && typeof Reflect.get(value, Symbol.iterator) == "function";
}

// How a value shows as text, as in Vue: nothing for null and undefined; JSON for arrays and plain
// objects (reading every key, so a reactive object's text follows its changes); String() for the rest,
// which keeps types with their own toString(), such as Date.
export function toDisplayString(value: unknown): string {
  if(value == null)
    return "";

  if(Array.isArray(value) || (typeof value == "object" && value.toString === Object.prototype.toString))
    return JSON.stringify(value, null, 2);

  return String(value);
}

// JavaScript's usual route from an object to a primitive: valueOf() if that gives one, otherwise String().
function toPrimitive(value: unknown) {
  if((typeof value != "object" || value == null) && typeof value != "function")
    return value;

  const primitive: unknown = value.valueOf();

  return (typeof primitive != "object" || primitive == null) && typeof primitive != "function"
    ? primitive
    : String(value);
}

// `-`, `*`, `/`, `%` and `**`: BigInt arithmetic on two BigInts, number arithmetic on anything else.
function arithmetic(operator: Extract<ScriptBinaryOperator, "-" | "*" | "/" | "%" | "**">, a: unknown, b: unknown) {
  if(typeof a == "bigint" && typeof b == "bigint") {
    switch(operator) {
      case "-":
        return a - b;
      case "*":
        return a * b;
      case "/":
        return a / b;
      case "%":
        return a % b;
      case "**":
        return a ** b;
      default:
        return unreachable(operator);
    }
  }

  const x = Number(assertNotBigInt(a));
  const y = Number(assertNotBigInt(b));

  switch(operator) {
    case "-":
      return x - y;
    case "*":
      return x * y;
    case "/":
      return x / y;
    case "%":
      return x % y;
    case "**":
      return x ** y;
    default:
      return unreachable(operator);
  }
}

// `&`, `|`, `^`, `<<`, `>>` and `>>>`: on two BigInts as BigInts (but `>>>`, which JavaScript refuses for
// them), on anything else as 32-bit integers.
function bitwise(operator: Extract<ScriptBinaryOperator, "&" | "|" | "^" | "<<" | ">>" | ">>>">, a: unknown, b: unknown) {
  if(typeof a == "bigint" && typeof b == "bigint") {
    switch(operator) {
      case "&":
        return a & b;
      case "|":
        return a | b;
      case "^":
        return a ^ b;
      case "<<":
        return a << b;
      case ">>":
        return a >> b;
      case ">>>":
        throw new TypeError("BigInts have no unsigned right shift; use >> instead.");
      default:
        return unreachable(operator);
    }
  }

  const x = Number(assertNotBigInt(a));
  const y = Number(assertNotBigInt(b));

  switch(operator) {
    case "&":
      return x & y;
    case "|":
      return x | y;
    case "^":
      return x ^ y;
    case "<<":
      return x << y;
    case ">>":
      return x >> y;
    case ">>>":
      return x >>> y;
    default:
      return unreachable(operator);
  }
}

// What a value is as a property key, as JavaScript makes one: a symbol as it is, anything else as text.
function toPropertyKey(value: unknown): PropertyKey {
  const primitive = toPrimitive(value);

  return typeof primitive == "symbol" ? primitive : String(primitive);
}

// JavaScript won't mix a BigInt with a number in arithmetic, or turn one into a number with `+`.
function assertNotBigInt(value: unknown) {
  if(typeof value == "bigint")
    throw new TypeError("Can't mix a BigInt with other types; convert it explicitly.");

  return value;
}

// Runs what an event does: untracked, in one batch, with a failure (or a promise that rejects later)
// reported instead of thrown. handle() uses it, and so do listeners given as functions (`m-on="{ … }"`,
// `onClick` in a spread).
export function safely(context: string, work: () => unknown) {
  try {
    const result = batch(() => untrack(work));

    if(result instanceof Promise)
      result.catch((error: unknown) => console.error(`[mana] ${context} failed:`, error));
  } catch(error) {
    console.error(`[mana] Couldn't run ${context}:`, error);
  }
}
