import { ElementModelHandler, Getter, PropertyContextEntry, PropertyValueVerifier, stringify } from '#!';
import { ParseParameter } from '#compile';
import { PropertyPointer, type Environment, stringIsCamelParameterName, stringIsKebabParameterName, EventHandler, PropertyMap, PropertyContext } from '#core';
import { ATTRIBUTE_CONFIGURATION_MAP, attributeDefaultTransform } from '#internal/document';
import { stringToCamelCase, stringToKebabCase } from '#util';

const ELEMENT_MODEL_HANDLER_REGEXES = [
  /^[A-Za-z_$][A-Za-z\d_$]*/,
] as const;

const POINTER_REGEXES = [
  /['"`>=<]/,
] as const;

function generateAttributeMap(parameters: ParseParameter[], environment: Environment): PropertyMap<Getter<any> | any> {
  const map: PropertyMap<Getter<any> | any> = new Map;

  for (const parameter of parameters) {
    if (parameter.type == 'DIRECTIVE' && parameter.directive.name != 'bind')
      continue;

    const pointer = generatePropertyPointer(parameter, environment);

    if (parameter.type == 'PLAIN')
      map.set(pointer, parameter.value);
    else {
      if (!parameter.value)
        throw new Error('Invalid attribute value');

      const getter = environment.getter(parameter.value.code);

      map.set(pointer, () => {
        const value = getter();
        const name = pointer.name;

        if (name === false && (typeof value != 'object' || !value))
          throw new Error('Invalid attribute value.');

        return value ?? null;
      });
    }
  }

  return map;
}

function generateEventMap(parameters: ParseParameter[], environment: Environment): PropertyMap<EventHandler | Getter<object>> {
  const map: PropertyMap<EventHandler | Getter<object>> = new Map;

  for (const parameter of parameters) {
    if (parameter.type != 'DIRECTIVE' || parameter.directive.name != 'on')
      continue;

    const pointer = generatePropertyPointer(parameter, environment, { computed: !parameter.directive.argument });

    if (!pointer.dynamic && pointer.key == false) {
      if (!parameter.value)
        throw new Error('Invalid attribute value');

      const getter = environment.getter(parameter.value.code);

      map.set(pointer, () => {
        const value = getter();

        if (typeof value != 'object' || !value)
          throw new Error('Invalid attribute value.');

        for (const [key, subvalue] of value instanceof Map ? value.entries() : Object.entries(value)) {
          if (typeof subvalue != 'function' && subvalue != null)
            throw new Error('Invalid attribute value');
        }

        return value;
      });
    } else {
      const callback = parameter.value
        ? environment.getter(parameter.value.accessor || parameter.value.func ? parameter.value.code : `function ($event) {\n${parameter.value.code}\n}`)()
        : null;

      if (callback && typeof callback != 'function')
        throw new Error('Invalid attribute value.');

      map.set(pointer, {
        listener: function (this: any, event: any) {
          if (event instanceof Event) {
            let cancelled = false;

            for (const modifier in parameter.directive.modifiers) {
              switch (modifier) {
                case 'prevent':
                  event.preventDefault();
                  break;
                case 'self':
                  cancelled = event.target != event.currentTarget ? true : cancelled;
                  break;
                case 'stop':
                  event.stopPropagation();
                  break;
              }
            }

            if (cancelled)
              return;
          }

          return callback?.call(this, event);
        },
        modifiers: parameter.directive.modifiers
      });
    }
  }

  return map;
}

function generatePropertyContext(target: PropertyMap<any>, inherited?: PropertyContext<any>, verify?: PropertyValueVerifier): PropertyContext<any> {
  return new Proxy(
    target,
    {
      has: (target, key) => {
        if (typeof key != 'string')
          return false;

        key = stringIsKebabParameterName(key) ? stringToCamelCase(key) : key;

        if (target.keys().some(pointer => pointer.key == key))
          return true;

        const broadPointer = target.keys().find(property => property.key === false);

        if (broadPointer) {
          const broad = (target.get(broadPointer) as Getter<object>)();

          for (const otherKey of broad instanceof Map ? broad.keys() : Object.keys(broad)) {
            if (typeof otherKey == 'string' && otherKey && key == (stringIsKebabParameterName(otherKey) ? stringToCamelCase(otherKey) : otherKey))
              return true;
          }
        }

        return !!inherited && key in inherited;
      },
      get: (target, key) => {
        if (key == Symbol.iterator)
          return getPropertyEntries.bind(null, target, inherited, verify);

        if (typeof key != 'string')
          return undefined;

        return getPropertyValue(key, target, inherited, verify);
      },
      set: () => false,
      deleteProperty: () => false,
      ownKeys: () => getPropertyKeys(target, inherited),
      getOwnPropertyDescriptor: () => ({
        configurable: true,
        enumerable: true,
      }),
    },
  ) as unknown as PropertyContext<any>;
}

function* getPropertyEntries(target: PropertyMap<any>, inherited?: PropertyContext<any>, verify?: PropertyValueVerifier): Generator<PropertyContextEntry<any>> {
  const keys = getPropertyKeys(target, inherited);

  for (const key of keys) {
    const name = stringIsCamelParameterName(key) ? stringToKebabCase(key) : key;
    const value = getPropertyValue(key, target, inherited, verify);

    yield { key, name, value };
  }
}

function getPropertyKeys(target: PropertyMap<any>, inherited?: PropertyContext<any>): string[] {
  const set = new Set<string>();

  for (const pointer of target.keys()) {
    const key = pointer.key;

    if (key)
      set.add(key);
  }

  const broadPointer = target.keys().find(property => property.key === false);

  if (broadPointer) {
    const broad = (target.get(broadPointer) as Getter<object>)();

    for (const key of broad instanceof Map ? broad.keys() : Object.keys(broad)) {
      if (typeof key == 'string' && key)
        set.add(stringIsKebabParameterName(key) ? stringToCamelCase(key) : key);
    }
  }

  if (inherited) {
    for (const key in inherited)
      set.add(key);
  }

  return set.values().toArray();
}

function generatePropertyPointer(parameter: ParseParameter, environment: Environment, options?: Pick<PropertyPointer, 'computed' | 'dynamic'>): PropertyPointer {
  let nameGetter: Getter<any> | null = null;

  if (parameter.type == 'DIRECTIVE' && typeof parameter.directive.argument == 'object' && !!parameter.directive.argument)
    nameGetter = environment.getter(parameter.directive.argument.code)

  return {
    computed: options?.computed ?? (parameter.type == 'DIRECTIVE' && !!parameter.value),
    dynamic: options?.dynamic ?? !!nameGetter,
    get name() {
      let name: string | false | null;

      if (parameter.type == 'PLAIN')
        name = parameter.name;
      else if (typeof parameter.directive.argument == 'string' || !parameter.directive.argument)
        name = parameter.directive.argument;
      else {
        name = stringify(nameGetter!()) || null;

        if (typeof name == 'string' && POINTER_REGEXES[0].test(name))
          throw new SyntaxError(`Invalid attribute name '${name}'`);
      }

      if (typeof name == 'string' && stringIsCamelParameterName(name))
        name = stringToKebabCase(name);

      return name;
    },
    get key() {
      const name = this.name;

      if (typeof name != 'string')
        return name;

      return stringIsKebabParameterName(name) ? stringToCamelCase(name) : name;
    },
  };
}

function getPropertyValue(key: string, target: PropertyMap<any>, inherited?: PropertyContext<any>, verify?: PropertyValueVerifier): any[] {
  key = stringIsKebabParameterName(key) ? stringToCamelCase(key) : key;

  let name: string;
  let values: any[] | null = null;

  const pointers = target.keys()
    .filter(pointer => pointer.key == key)
    .reduce((acc, pointer) => {
      if (acc.some(other => !!other.computed == !!pointer.computed)) {
        if (!pointer.dynamic)
          throw new Error(`Duplicate attribute name '${pointers[0].name}'.`)
      } else
        acc.push(pointer);

      if (!pointer.dynamic)
        name ??= pointer.name as string;

      return acc;
    }, [] as PropertyPointer[]);

  if (pointers.length) {
    name ??= pointers[0].name as string;
    values = pointers.map(pointer => pointer.computed ? target.get(pointer)() : target.get(pointer));
  }

  if (!values) {
    const broadPointer = target.keys().find(property => property.key === false);

    if (broadPointer) {
      const broad = (target.get(broadPointer) as Getter<object>)();

      for (const [otherKey, value] of broad instanceof Map ? broad.entries() : Object.entries(broad)) {
        if (typeof otherKey == 'string' && otherKey && key == (stringIsKebabParameterName(otherKey) ? stringToCamelCase(otherKey) : otherKey)) {
          values = [value];
          break;
        }
      }
    }
  }

  if (values) {
    if (verify)
      return verify(name!, values);

    if (values.length > 1 || values.length < 1)
      throw new Error('Invalid attribute value.');

    return values[0];
  }

  return inherited?.[key];
}

function verifyAttributeValue(name: string, values: any[]): any {
  if (values.length > (ATTRIBUTE_CONFIGURATION_MAP[name]?.compound ? 2 : 1))
    throw new Error(`Duplicate attribute name '${name}'.`);

  return ATTRIBUTE_CONFIGURATION_MAP[name]?.transform
    ? ATTRIBUTE_CONFIGURATION_MAP[name].transform!(values)
    : attributeDefaultTransform(name, values);
}

function verifyEventValue(name: string, values: any): EventHandler | EventListener | null {
  if (values.length > 1)
    throw new Error(`Duplicate event name '${name}'.`);

  if (typeof values[0] == 'function' || typeof values[0] == 'object' || values[0] == null)
    return values[0];

  throw new Error('Invalid event value.');
}

export function generateAttributeContext(parameters: ParseParameter[], environment: Environment, inherited?: PropertyContext<any>): PropertyContext<any> {
  return generatePropertyContext(generateAttributeMap(parameters, environment), inherited, verifyAttributeValue);
}

export function generateElementModelHandler(parameters: ParseParameter[], environment: Environment): ElementModelHandler | null {
  let handler = null;

  for (const parameter of parameters) {
    if (parameter.type != 'DIRECTIVE' || parameter.directive.name != 'model')
      continue;

    if (handler)
      throw new Error('Duplicate model binding.');

    if (parameter.directive.argument || !parameter.value || !parameter.value.accessor)
      throw new Error('Invalid model binding.');

    const [id] = parameter.value.code.match(ELEMENT_MODEL_HANDLER_REGEXES[0])!;

    handler = {
      get: environment.getter(parameter.value.code),
      set: environment.getter(`${id}__value => ${parameter.value.code} = ${id}__value`)(),
    };
  }

  return handler;
}

export function generateEventContext(parameters: ParseParameter[], environment: Environment, inherited?: PropertyContext<EventHandler | EventListener | null>): PropertyContext<EventHandler | EventListener | null> {
  return generatePropertyContext(generateEventMap(parameters, environment), inherited, verifyEventValue);
}
