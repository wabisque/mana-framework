import type {
  ScriptNode,
  TemplateAttribute,
  TemplateBindDirective,
  TemplateModelDirective,
  TemplateParameter,
} from "@mana-js/parser";
import { isReservedAttribute, normaliseDirectiveSegment } from "@mana-js/parser/internal/directive";
import { Effect, Signal } from "@mana-js/reactivity";
import { batch, untrack } from "@mana-js/reactivity/internal/tracking";
import { DEVELOPMENT } from "@mana-js/shared/mode";
import type { Component, ComponentPropDefinition, ComponentProps, PropType } from "#core";
import type { Environment, InheritedParameters } from "#renderer";
import { Evaluator } from "#renderer";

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

// What's wrong with a prop's value, if anything: its type, then its validator, then each item (C12). null
// and undefined only fail a required prop.
export function checkProp(name: string, definition: ComponentPropDefinition, value: unknown) {
  if(value == null)
    return definition.required ? `The required prop "${name}" is missing.` : null;

  const types = propTypes(definition);

  if(types.length && !types.some(type => matchesPropType(value, type)))
    return `The prop "${name}" expects ${types.map(type => type.name).join(" or ")}, but got ${describeValue(value)}.`;

  if(definition.validator && !definition.validator(value))
    return `The prop "${name}" isn't what its validator expects: got ${describeValue(value)}.`;

  if(definition.items) {
    if(!Array.isArray(value))
      return `The prop "${name}" expects an array, but got ${describeValue(value)}.`;

    const items = definition.items;
    const index = value.findIndex(item => !items(item));

    if(index >= 0)
      return `Item ${index} of the prop "${name}" isn't what its items check expects: got ${describeValue(value[index])}.`;
  }

  return null;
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

// The instance's props (C2). Each declared prop is a signal behind a getter, so reading one is
// tracked and nothing can assign to it. Its value comes from the tag: a plain attribute gives text, and
// `:prop` is an effect that evaluates the expression where the tag was written, so it stays live.
// A prop the tag doesn't pass takes its default. Problems are warnings, as in Vue.
// `m-model="target"` fills the `modelValue` prop (`m-model:title` fills `title`) and links it (C4): it
// reads the target like `:prop` does, and writing it, from the child's template or setup(), writes
// the target in the parent. That's the only prop that can be written.
// At another component's root, what that component passes on can fill props too (C10); it wins over
// the tag's own, as later groups do.
export function componentProps(definition: Component, groups: readonly InheritedParameters[]): ComponentProps {
  const props: Record<string, unknown> = {};
  const passed = new Map<string, { parameter: TemplateAttribute | TemplateBindDirective | TemplateModelDirective; environment: Environment; order: number }>();
  const spreads: { node: ScriptNode; environment: Environment; context: string; order: number; name: ScriptNode | null }[] = [];
  let order = 0;

  for(const { parameters, scope: { environment } } of groups) {
    for(const parameter of parameters) {
      const name = propName(parameter);

      order++;

      // `m-bind="object"` can fill any prop its object has a key for, unless a later parameter does. A
      // dynamic `:[name]` can fill the prop it names, only if nothing else does.
      if(parameter.type == "directive" && !parameter.isCustom && parameter.name == "bind" && parameter.argument == null)
        spreads.push({ node: parameter.value.node, environment, context: parameter.source.trim(), order, name: parameter.dynamic?.node ?? null });

      if(parameter.type == "directive" && !parameter.isCustom && parameter.name == "model" && parameter.dynamic) {
        if(DEVELOPMENT)
          console.warn(`[mana] ${parameter.source.trim()}: m-model with a dynamic argument isn't supported (at ${parameter.start}).`);

        continue;
      }

      if(DEVELOPMENT && parameter.type == "directive" && !parameter.isCustom && parameter.name == "model" && name != null && !Object.hasOwn(definition.props ?? {}, name))
        console.warn(`[mana] ${parameter.source.trim()} needs the component to declare a "${name}" prop (at ${parameter.start}).`);

      if(name != null && (parameter.type == "attribute" || (!parameter.isCustom && (parameter.name == "bind" || parameter.name == "model"))))
        passed.set(name, { parameter, environment, order });
    }
  }

  for(const [name, prop] of Object.entries(definition.props ?? {})) {
    const source = passed.get(name) ?? null;
    const signal = new Signal<unknown>(undefined);
    let fallback: { value: unknown } | null = null;

    // The default is worked out once per instance, the first time it's needed.
    const settle = (value: unknown, given: boolean) => {
      const resolved = resolveProp(prop, value, given, () => (fallback ??= { value: propDefault(prop) }).value);
      const problem = checkProp(name, prop, resolved);

      if(DEVELOPMENT && problem)
        console.warn(`[mana] ${problem}`);

      signal.value = resolved;
    };

    // In the order written, the last parameter that gives the prop a value wins: its own, or a spread's key.
    const spreading = spreads.filter(spread => spread.name == null && spread.order > (source?.order ?? 0));
    const fallbacks = spreads.filter(spread => spread.name != null);

    if(source?.parameter.type == "directive" || spreading.length || fallbacks.length) {
      new Effect(() => {
        let value: unknown = undefined;
        let given = source != null;

        if(source?.parameter.type == "directive")
          value = Evaluator.attempt(source.parameter.value.node, source.environment, source.parameter.source.trim());
        else if(source)
          value = source.parameter.value ?? "";

        for(const spread of spreading) {
          const object = Evaluator.attempt(spread.node, spread.environment, spread.context);

          for(const [key, item] of typeof object == "object" && object != null ? Object.entries(object) : []) {
            if(normaliseDirectiveSegment(key) == name) {
              value = item;
              given = true;
            }
          }
        }

        for(const { context, environment, name: key, node } of fallbacks) {
          if(!given && key && normaliseDirectiveSegment(String(Evaluator.attempt(key, environment, context))) == name) {
            value = Evaluator.attempt(node, environment, context);
            given = true;
          }
        }

        settle(value, given);
      });
    } else
      settle(source ? source.parameter.value ?? "" : undefined, source != null);

    if(source?.parameter.type == "directive" && source.parameter.name == "model") {
      const { environment, parameter: { value } } = source;

      Object.defineProperty(props, name, {
        enumerable: true,
        get: () => signal.value,
        set: (next: unknown) => batch(() => untrack(() => Evaluator.assign(value.node, environment, () => next))),
      });
    } else if(prop.model) {
      // A two-way prop the tag didn't link keeps its own value, as Vue's defineModel() does.
      Object.defineProperty(props, name, {
        enumerable: true,
        get: () => signal.value,
        set: (next: unknown) => {
          signal.value = next;
        },
      });
    } else
      Object.defineProperty(props, name, {
        enumerable: true,
        get: () => signal.value,
      });
  }

  return Object.freeze(props);
}

// The prop a parameter would fill: `placeholder-text` and `:placeholder-text` fill `placeholderText`,
// and m-model fills `modelValue` (or its argument). Anything else fills none.
export function propName(parameter: TemplateParameter) {
  if(parameter.type == "attribute")
    return isReservedAttribute(parameter.key) ? null : normaliseDirectiveSegment(parameter.key);

  if(parameter.isCustom)
    return null;

  if(parameter.name == "bind")
    return parameter.argument == null || isReservedAttribute(parameter.argument) ? null : normaliseDirectiveSegment(parameter.argument);

  if(parameter.name == "model")
    return normaliseDirectiveSegment(parameter.argument ?? "modelValue");

  return null;
}
