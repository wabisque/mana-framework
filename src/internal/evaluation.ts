import { unreachable } from "#internal/core";
import type { ScriptBinaryOperator, ScriptPrefixOperator } from "#internal/script";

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

// A binary operator applied the way JavaScript applies it. `+`, the arithmetic and the comparisons first
// turn objects into primitives; then `+` joins text if either side is a string and adds numbers
// otherwise, and the comparisons compare text if both sides are strings and numbers otherwise.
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
    default:
      return unreachable(operator);
  }
}

// A prefix operator applied the way JavaScript applies it: `+` and `-` turn the value into a number (a
// BigInt stays one for `-`, and `+` refuses it, as in JavaScript).
export function evaluateUnary(operator: ScriptPrefixOperator, argument: unknown): unknown {
  switch(operator) {
    case "!":
      return !argument;
    case "typeof":
      return typeof argument;
  }

  const value = toPrimitive(argument);

  switch(operator) {
    case "+":
      return Number(assertNotBigInt(value));
    case "-":
      return typeof value == "bigint" ? -value : -Number(value);
    default:
      return unreachable(operator);
  }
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

// JavaScript won't mix a BigInt with a number in arithmetic, or turn one into a number with `+`.
function assertNotBigInt(value: unknown) {
  if(typeof value == "bigint")
    throw new TypeError("Can't mix a BigInt with other types; convert it explicitly.");

  return value;
}
