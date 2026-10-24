import type { ComponentPropDefinition, PropType } from "#!";

// A prop's types as a list: none (anything goes), one, or several.
export function propTypes(definition: ComponentPropDefinition): readonly PropType[] {
  const { type } = definition;

  if(type == null)
    return [];

  return typeof type == "function" ? [type] : type;
}

// Whether a value is one of a prop's types, as Vue checks: the primitives by `typeof`, Array with
// Array.isArray, Object as a plain object, and any other class with instanceof.
export function matchesPropType(value: unknown, type: PropType) {
  switch(type) {
    case String:
      return typeof value == "string";
    case Number:
      return typeof value == "number";
    case Boolean:
      return typeof value == "boolean";
    case BigInt:
      return typeof value == "bigint";
    case Symbol:
      return typeof value == "symbol";
    case Function:
      return typeof value == "function";
    case Array:
      return Array.isArray(value);
    case Object:
      return Object.prototype.toString.call(value) == "[object Object]";
    default:
      return value instanceof type;
  }
}

// What a prop ends up as, given what the tag passed, as in Vue:
// - undefined (not passed, or bound to undefined) takes the default, which `fallback` works out;
// - a Boolean prop turns "" (a bare attribute, `<Button disabled>`) into true, and a missing value with
//   no default into false.
export function resolveProp(definition: ComponentPropDefinition, value: unknown, passed: boolean, fallback: () => unknown) {
  const types = propTypes(definition);

  if(value === undefined && Object.hasOwn(definition, "default"))
    value = fallback();

  if(types.includes(Boolean)) {
    if(!passed && value === undefined)
      return false;

    // `<X flag>` means true, unless String comes before Boolean: then "" is the string it says it is.
    const string = types.indexOf(String);

    if(value === "" && (string == -1 || types.indexOf(Boolean) < string))
      return true;
  }

  return value;
}

// A default that's a function gives the value instead, so every instance gets its own object or array,
// unless the prop is a Function: then the function is the default.
export function propDefault(definition: ComponentPropDefinition) {
  const types = propTypes(definition);
  const value: unknown = definition.default;

  return typeof value == "function" && !types.includes(Function)
    ? value()
    : value;
}

// What's wrong with a prop's value, if anything. null and undefined only fail a required prop.
export function checkProp(name: string, definition: ComponentPropDefinition, value: unknown) {
  if(value == null)
    return definition.required ? `The required prop "${name}" is missing.` : null;

  const types = propTypes(definition);

  if(!types.length || types.some(type => matchesPropType(value, type)))
    return null;

  return `The prop "${name}" expects ${types.map(type => type.name).join(" or ")}, but got ${describeValue(value)}.`;
}

function describeValue(value: unknown) {
  if(typeof value == "string")
    return `the string ${JSON.stringify(value)}`;

  if(typeof value == "function")
    return "a function";

  if(typeof value == "object" && value != null)
    return value.constructor?.name ?? "an object";

  return `${typeof value} ${String(value)}`;
}
