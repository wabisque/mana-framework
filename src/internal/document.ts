import { Getter, Setter } from '#!';
import type {
  AttributeProperty,
  Aspects,
  EventProperty,
  Property,
  PropertyEntry,
  Environment,
  EnvironmentScopeArguments,
  NormalisedComponentData,
  ModelProperty,
} from '#engine';
import type { ComponentData, DirectiveModifiers } from '#entity';
import { extractCode } from '#internal/code';
import { REACTIVE_TARGET } from '#internal/reactive';
import { getAttributeConfiguration, getEventConfiguration } from '#internal/render';
import { Signal } from '#reactivity';
import type { ParseParameter } from '#rendering';
import { stringIsCamelCase, stringIsKebabCase, stringToCamelCase, stringToKebabCase } from '#util';

const COMPONENT_DATA_PROXY_HANDLERS: ProxyHandler<ComponentData> = {
  has: (target, key) => key != REACTIVE_TARGET && Object.hasOwn(target, key),
  get: (target, key, receiver) => {
    if (key == REACTIVE_TARGET)
      return target;

    if (typeof key == 'string' && Object.hasOwn(target, key)) {
      const value = Reflect.get(target, key, receiver);

      if (value instanceof Signal)
        return value.value;

      return value;
    }
  },
  set: (target, key, value, receiver) => {
    if (typeof key == 'string' && Object.hasOwn(target, key)) {
      if (target[key] instanceof Signal)
        return Reflect.set(target[key], 'value', value);

      return Reflect.set(target, key, value, receiver);
    }

    return false;
  },
  deleteProperty: () => false,
};

const ENVIRONMENT_SCOPE_ARGS_PROXY_HANDLER: ProxyHandler<any[]> = {
  get: (target, key) => {
    if (typeof key == 'string' && !isNaN(Number(key))) {
      const value = target[Number(key)];

      return value instanceof Signal ? value.value : value;
    }

    return target[key as keyof typeof target];
  },
};

function generateDocumentAttribute(key: Getter<any> | string, value: Getter<any> | string | null): AttributeProperty {
  return {
    type: 'ATTRIBUTE',
    get name() {
      return generateDocumentPropertyName(typeof key == 'function' ? key() : key);
    },
    get pattern() {
      return generateDocumentPropertyPattern(this.name);
    },
    get value() {
      return typeof value == 'function' ? value() : value;
    },
    computed: typeof value == 'function',
    dynamic: typeof key == 'function',
  };
}

function generateDocumentEvent(key: Getter<any> | string, listener: EventListener, modifiers: DirectiveModifiers = {}): EventProperty {
  return {
    type: 'EVENT',
    get event() {
      return generateDocumentPropertyName(typeof key == 'function' ? key() : key);
    },
    get name() {
      const event = this.event;

      return event != null
        ? `on${stringIsKebabCase(event) ? '-' : ''}${event}`
        : null;
    },
    get pattern() {
      return generateDocumentPropertyPattern(this.name);
    },
    listener,
    modifiers,
    computed: true,
    dynamic: typeof key == 'function',
  };
}

function generateDocumentModel(key: Getter<any> | string | null, value: Getter<any>, setter: Setter<any>, modifiers: DirectiveModifiers): ModelProperty {
  return {
    type: 'MODEL',
    get name() {
      return generateDocumentPropertyName(typeof key == 'function' ? key() : key);
    },
    get pattern() {
      return generateDocumentPropertyPattern(this.name);
    },
    get value() {
      return value();
    },
    setter,
    modifiers,
    computed: true,
    dynamic: typeof key == 'function',
  };
}

function generateDocumentPropertyName(key: any): string | null {
  if (key == null)
    return null;

  if (typeof key != 'string' || /^['"`>=<]+$/.test(key))
    throw new Error('Invalid property name.');

  return stringIsCamelCase(key) ? stringToKebabCase(key) : key;
}

function generateDocumentPropertyPattern(name: string | null): RegExp | null {
  return name != null
    ? new RegExp(`^${RegExp.escape(name)}${stringIsKebabCase(name)
      ? `|${RegExp.escape(stringToCamelCase(name))}`
      : ''}$`)
    : null;
}

export function generateDocumentAspects(parameters: ParseParameter[], environment: Environment): Aspects {
  const properties: Property[] = [];
  let attributeFallback: Getter<AttributeProperty[]> | null = null;
  let eventFallback: Getter<EventProperty[]> | null = null;

  for (const parameter of parameters) {
    switch (parameter.type) {
      case 'PLAIN':
        properties.push(generateDocumentAttribute(parameter.name, parameter.value));
        break;
      case 'DIRECTIVE':
        switch (parameter.name) {
          case 'bind':
            if (!parameter.value)
              throw new Error('Invalid attribute value.');

            if (!parameter.argument && !attributeFallback) {
              const fallbackGetter = environment.getter(parameter.value);

              attributeFallback = () => {
                const fallback = fallbackGetter();
                const attributes: AttributeProperty[] = [];

                if (typeof fallback != 'object' || !fallback)
                  throw new Error('Invalid attribute value.');

                for (const [key, value] of fallback instanceof Map ? fallback.entries() : Object.entries(fallback)) {
                  if (typeof key == 'string' && value != null)
                    attributes.push(generateDocumentAttribute(() => key, () => value));
                }

                return attributes;
              };
            } else if (parameter.argument) {
              const valueGetter = environment.getter(parameter.value);

              properties.push(generateDocumentAttribute(
                typeof parameter.argument == 'string' ? parameter.argument : environment.getter(parameter.argument),
                valueGetter,
              ));
            }

            break;
          case 'model':
            if (!parameter.value)
              throw new Error(`Invalid model value.`);

            properties.push(generateDocumentModel(
              typeof parameter.argument == 'object' && parameter.argument
                ? environment.getter(parameter.argument)
                : parameter.argument,
              environment.getter(parameter.value),
              environment.setter(parameter.value),
              parameter.modifiers,
            ));
            break;
          case 'on':
            if (!parameter.argument && !parameter.value)
              throw new Error(`Invalid event value.`);

            if (!parameter.argument && !eventFallback) {
              if (!parameter.value)
                throw new Error(`Invalid event value.`);

              const fallbackGetter = environment.getter(parameter.value);

              eventFallback = () => {
                const fallback = fallbackGetter();
                const events: EventProperty[] = [];

                if (typeof fallback != 'object' || !fallback)
                  throw new Error('Invalid event value.');

                for (const [key, value] of fallback instanceof Map ? fallback.entries() : Object.entries(fallback)) {
                  if (typeof key == 'string' && value != null) {
                    if (typeof value != 'function')
                      throw new Error('Invalid event listener.');

                    events.push(generateDocumentEvent(key, value));
                  }
                }

                return events;
              };
            } else if (parameter.argument) {
              const valueGetter = environment.getter(parameter.value
                ? (parameter.value!.isAccessor || parameter.value!.isFunction ? parameter.value
                  : extractCode(`function ($event) {\n${parameter.value!.value}\n}`))
                : extractCode(`function() {}`));
              const callback = valueGetter();

              if (typeof callback != 'function')
                throw new Error('Invalid event listener.');

              const listener = function (this: any, event: any, ...args: any[]) {
                if (event instanceof Event) {
                  let cancelled = false;

                  for (const modifier in parameter.modifiers) {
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

                return callback.call(this, event, ...args);
              };

              properties.push(generateDocumentEvent(
                typeof parameter.argument == 'string' ? parameter.argument : environment.getter(parameter.argument),
                listener,
                parameter.modifiers,
              ));
            }

            break;
        }

        break;
    }
  }

  const getEntries = function* () {
    const names = getNames();

    for (const name of names) {
      const property = getValue(name);

      if (property)
        yield property;
    }
  };

  const getNames = (): (string | null)[] => {
    let hasNull = false;
    const names: Set<string | null> = new Set;

    for (const property of properties) {
      if (property.name == null && property.type == 'MODEL' && !property.dynamic)
        hasNull = true;

      if (property.name)
        names.add(property.name);
    }

    if (eventFallback) {
      for (const event of eventFallback()) {
        if (event.name)
          names.add(event.name);
      }
    }

    if (attributeFallback) {
      for (const attribute of attributeFallback()) {
        if (attribute.name)
          names.add(attribute.name);
      }
    }

    if (hasNull)
      names.add(null);

    return [...names];
  };

  const getValue = (key: string | null): PropertyEntry | null => {
    const found: Property[] = [];

    for (const property of properties) {
      if (key != null && property.pattern?.test(key) || key == null && property.name == key) {
        if (property.type == 'MODEL') {
          found.splice(0, found.length, property);
          break;
        }

        if (!found.length || found[0].type == property.type && !!found[0].computed != !!property.computed)
          found.push(property);
      }
    }

    if (key != null) {
      if (!found.length && eventFallback) {
        for (const event of eventFallback()) {
          if (event.pattern?.test(key)) {
            found.push(event);
            break;
          }
        }
      }

      if (!found.length && attributeFallback) {
        for (const attribute of attributeFallback()) {
          if (attribute.pattern?.test(key)) {
            found.push(attribute);
            break;
          }
        }
      }
    }

    if (!found.length)
      return null;

    switch (found[0].type) {
      case 'ATTRIBUTE':
        return getAttributeConfiguration(found[0].name!).combinator?.(...found as AttributeProperty[]) ?? null;
      case 'EVENT':
        return getEventConfiguration(found[0].name!).combinator?.(...found as EventProperty[]) ?? null;
      case 'MODEL':
        return getAttributeConfiguration(found[0].name!).combinator?.(...found as ModelProperty[]) ?? null;
    }
  };

  return new Proxy({}, {
    has: (_, key) => {
      if (typeof key != 'string')
        return false;

      return (properties.some(property => property.pattern?.test(key) ?? false)
        || eventFallback?.().some(event => event.pattern?.test(key) ?? false)
        || attributeFallback?.().some(attribute => attribute.pattern?.test(key) ?? false)) ?? false;
    },
    get: (_, key) => {
      if (key == Symbol.iterator)
        return getEntries;

      if (typeof key == 'string') {
        const property = getValue(key);

        switch (property?.type) {
          case 'ATTRIBUTE':
            return property.value;
          case 'EVENT':
            return property.listener;
        }

        return undefined;
      }
    },
    set: () => false,
    deleteProperty: () => false,
    ownKeys: () => getNames().filter(key => key != null),
    getOwnPropertyDescriptor: () => ({
      configurable: true,
      enumerable: true,
    }),
  }) as Aspects;
}

export function generateEnvironmentScopeArgs(...values: any[]): EnvironmentScopeArguments {
  return new Proxy(values, ENVIRONMENT_SCOPE_ARGS_PROXY_HANDLER)
}

export function isValidDirective(directive: string): boolean {
  return /[A-Za-z_$][A-Za-z\d_$]*(?:-[A-Za-z\d_$]+)*/.test(directive);
}

export function isValidTag(tag: string): boolean {
  return /^[a-z][a-z\d]*(-[a-z\d]+)*|[A-Z][A-Za-z\d]*$/.test(tag);
}

export function normaliseComponentData<const TData extends ComponentData>(data: TData): NormalisedComponentData<TData> {
  return new Proxy(data, COMPONENT_DATA_PROXY_HANDLERS) as NormalisedComponentData<TData>;
}
