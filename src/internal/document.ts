import { Getter } from '#!';
import type { ComponentData, DocumentAttribute, DocumentAttrs, DocumentEvent, DocumentProperty, DocumentPropertyEntry, Environment, EnvironmentScopeArgs, NormalisedComponentData } from '#engine';
import { REACTIVE_TARGET } from '#internal/reactive';
import { Ref } from '#reactivity';
import { ParseParameter } from '#rendering';
import { toCamelCase } from '#util';
import { getAttributeConfiguration, getEventConfiguration } from './render';

const COMPONENT_DATA_PROXY_HANDLERS: ProxyHandler<ComponentData> = {
  has: (target, key) => key != REACTIVE_TARGET && Object.hasOwn(target, key),
  get: (target, key, receiver) => {
    if (key == REACTIVE_TARGET)
      return target;

    if (typeof key == 'string' && Object.hasOwn(target, key)) {
      const value = Reflect.get(target, key, receiver);

      if (value instanceof Ref)
        return value.value;

      return value;
    }
  },
  set: (target, key, value, receiver) => {
    if (typeof key == 'string' && Object.hasOwn(target, key)) {
      if (target[key] instanceof Ref)
        return Reflect.set(target[key], 'value', value);

      return Reflect.set(target, key, value, receiver);
    }

    return false;
  },
  deleteProperty: () => false,
};

const ENVIRONMENT_SCOPE_ARGS_PROXY_HANDLER: ProxyHandler<Getter<any>[]> = {
  get: (target, key) => {
    if (typeof key == 'string' && !isNaN(Number(key)))
      return target[Number(key)]();

    return target[key as keyof typeof target];
  },
};

export function generateDocumentAttrs(parameters: ParseParameter[], environment: Environment): DocumentAttrs {
  const properties: DocumentProperty[] = [];
  let attributeFallback: Getter<DocumentAttribute[]> | null = null;
  let eventFallback: Getter<DocumentEvent[]> | null = null;

  for (const parameter of parameters) {
    switch (parameter.type) {
      case 'PLAIN':
        properties.push({
          type: 'ATTRIBUTE',
          name: parameter.name,
          pattern: new RegExp(`^${RegExp.escape(parameter.name)}|${RegExp.escape(toCamelCase(parameter.name))}$`),
          value: parameter.value,
        });
        break;
      case 'DIRECTIVE':
        switch (parameter.name) {
          case 'bind':
          case 'on':
            if ((parameter.name == 'bind' || !parameter.argument) && !parameter.value)
              throw new Error(`Invalid ${parameter.name == 'bind' ? 'attribute' : 'event'} value.`);

            if (!parameter.argument) {
              if (parameter.name == 'bind' && !attributeFallback) {
                const getter = environment.getter(parameter.value!.value);

                attributeFallback = () => {
                  const value = getter();
                  const attributes: DocumentAttribute[] = [];

                  if (typeof value != 'object' || !value)
                    throw new Error('Invalid attribute value.');

                  for (let [key, subvalue] of value instanceof Map ? value.entries() : Object.entries(value)) {
                    if (typeof key != 'string')
                      continue;

                    if (subvalue != null) {
                      key = key.toLowerCase();

                      if (!/^[^'"`>=<]+$/.test(key))
                        throw new Error('Invalid attribute name.');

                      attributes.push({
                        type: 'ATTRIBUTE',
                        name: key,
                        pattern: new RegExp(`^${RegExp.escape(key)}|${RegExp.escape(toCamelCase(key))}$`),
                        value: subvalue,
                        computed: true,
                      });
                    }
                  }

                  return attributes;
                };
              } else if (parameter.name == 'on' && !eventFallback) {
                const getter = environment.getter(parameter.value!.value);

                eventFallback = () => {
                  const value = getter();
                  const events: DocumentEvent[] = [];

                  if (typeof value != 'object' || !value)
                    throw new Error('Invalid event value.');

                  for (let [key, subvalue] of value instanceof Map ? value.entries() : Object.entries(value)) {
                    if (typeof key != 'string')
                      continue;

                    if (subvalue != null) {
                      key = key.toLowerCase();

                      if (!/^[^'"`>=<]+$/.test(key))
                        throw new Error('Invalid attribute name.');

                      if (typeof subvalue != 'function')
                        throw new Error('Invalid event listener.');

                      events.push({
                        type: 'EVENT',
                        name: `on-${key}`,
                        pattern: new RegExp(`^${RegExp.escape(`on-${key}`)}|${RegExp.escape(toCamelCase(`on-${key}`))}$`),
                        event: key,
                        listener: subvalue,
                        modifiers: {},
                        computed: true,
                      });
                    }
                  }

                  return events;
                };
              }
            } else if (typeof parameter.argument == 'string') {
              const getter = environment.getter(
                parameter.name == 'bind'
                  ? parameter.value!.value : (parameter.value ? (parameter.value!.isAccessor || parameter.value!.isFunction
                    ? parameter.value!.value : `function ($event) {\n${parameter.value!.value}\n}`) : `function() {}`)
              );

              if (parameter.name == 'bind') {
                properties.push({
                  type: 'ATTRIBUTE',
                  name: parameter.argument,
                  pattern: new RegExp(`^${RegExp.escape(parameter.argument)}|${RegExp.escape(toCamelCase(parameter.argument))}$`),
                  get value() {
                    return getter();
                  },
                  computed: true,
                });
              } else {
                const callback = getter();

                if (typeof callback != 'function')
                  throw new Error('Invalid event listener.');

                properties.push({
                  type: 'EVENT',
                  name: `on-${parameter.argument}`,
                  pattern: new RegExp(`^${RegExp.escape(`on-${parameter.argument}`)}|${RegExp.escape(toCamelCase(`on-${parameter.argument}`))}$`),
                  event: parameter.argument,
                  listener: function (this: any, event: any, ...args: any[]) {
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
                  },
                  modifiers: parameter.modifiers,
                  computed: true,
                });
              }
            } else {
              const nameGetter = environment.getter(parameter.argument.value);
              const valueGetter = environment.getter(
                parameter.name == 'bind'
                  ? parameter.value!.value : (parameter.value ? (parameter.value!.isAccessor || parameter.value!.isFunction
                    ? parameter.value!.value : `function ($event) {\n${parameter.value!.value}\n}`) : `function() {}`)
              );

              if (parameter.name == 'bind') {
                properties.push({
                  type: 'ATTRIBUTE',
                  get name() {
                    const name = nameGetter() ?? null;

                    if (!(name == null || typeof name == 'string' && /^[^'"`>=<]+$/.test(name)))
                      throw new Error('Invalid attribute name.');

                    return name;
                  },
                  get pattern() {
                    const name = nameGetter() ?? null;

                    if (!(name == null || typeof name == 'string' && /^[^'"`>=<]+$/.test(name)))
                      throw new Error('Invalid attribute name.');

                    return name
                      ? new RegExp(`^${RegExp.escape(name)}|${RegExp.escape(toCamelCase(name))}$`)
                      : null;
                  },
                  get value() {
                    return valueGetter();
                  },
                  computed: true,
                });
              } else {
                const listener = valueGetter();

                if (typeof listener != 'function')
                  throw new Error('Invalid event listener.');

                properties.push({
                  type: 'EVENT',
                  get name() {
                    const name = nameGetter() ?? null;

                    if (!(name == null || typeof name == 'string' && /^[^'"`>=<]+$/.test(name)))
                      throw new Error('Invalid event name.');

                    return name ? `on-${name}` : null;
                  },
                  get pattern() {
                    const name = nameGetter() ?? null;

                    if (!(name == null || typeof name == 'string' && /^[^'"`>=<]+$/.test(name)))
                      throw new Error('Invalid attribute name.');

                    return name
                      ? new RegExp(`^${RegExp.escape(`on-${name}`)}|${RegExp.escape(toCamelCase(`on-${name}`))}$`)
                      : null;
                  },
                  get event() {
                    const name = nameGetter() ?? null;

                    if (!(name == null || typeof name == 'string' && /^[^'"`>=<]+$/.test(name)))
                      throw new Error('Invalid event name.');

                    return name;
                  },
                  listener,
                  modifiers: parameter.modifiers,
                  computed: true,
                });
              }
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

  const getNames = (): string[] => {
    const names: Set<string> = new Set;

    properties.forEach(property => property.name && names.add(property.name));
    eventFallback?.().forEach(event => event.name && names.add(event.name));
    attributeFallback?.().forEach(attribute => attribute.name && names.add(attribute.name));

    return names.values().toArray();
  };

  const getValue = (key: string): DocumentPropertyEntry | null => {
    let found = properties
      .filter(property => property.pattern?.test(key))
      .reduce((acc, property) => {
        if (!acc.some(other => !!other.computed == !!property.computed) && acc.every(other => other.type == property.type))
          acc.push(property);

        return acc;
      }, [] as DocumentProperty[]);

    if (!found.length && eventFallback) {
      found = eventFallback()
        .filter(property => property.pattern?.test(key))
        .reduce((acc, property) => {
          if (!acc.some(other => !!other.computed == !!property.computed) && acc.every(other => other.type == property.type))
            acc.push(property);

          return acc;
        }, [] as DocumentEvent[]);
    }

    if (!found.length && attributeFallback) {
      found = attributeFallback()
        .filter(property => property.pattern?.test(key))
        .reduce((acc, property) => {
          if (!acc.some(other => !!other.computed == !!property.computed) && acc.every(other => other.type == property.type))
            acc.push(property);

          return acc;
        }, [] as DocumentAttribute[]);
    }

    switch (found[0].type) {
      case 'ATTRIBUTE':
        return getAttributeConfiguration(found[0].name!).combinator?.(...found as DocumentAttribute[]) ?? null;
      case 'EVENT':
        return getEventConfiguration(found[0].name!).combinator?.(...found as DocumentEvent[]) ?? null;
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
          default:
            return;
        }
      }
    },
    set: () => false,
    deleteProperty: () => false,
    ownKeys: () => getNames(),
    getOwnPropertyDescriptor: () => ({
      configurable: true,
      enumerable: true,
    }),
  }) as DocumentAttrs;
}

export function generateEnvironmentScopeArgs(getters: Getter<any>[]): EnvironmentScopeArgs {
  return new Proxy(getters, ENVIRONMENT_SCOPE_ARGS_PROXY_HANDLER)
}

export function isValidDirective(directive: string): boolean {
  return /[A-Za-z_$][A-Za-z\d_$]*(?:-[A-Za-z\d_$]+)*/.test(directive);
}

export function isValidTag(tag: string): boolean {
  return /^[a-z][a-z\d]*(-[a-z\d]+)*|[A-Z][A-Za-z\d]*$/.test(tag);
}

export function normaliseComponentData(data: ComponentData): NormalisedComponentData {
  return new Proxy(data, COMPONENT_DATA_PROXY_HANDLERS) as NormalisedComponentData;
}
