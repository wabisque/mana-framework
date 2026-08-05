import type {
  AttributeConfiguration,
  DirectiveConfiguration,
  ElementConfiguration,
  EventConfiguration,
} from '#rendering';
import { stringify } from '#util';

const DEFAULT = Symbol('Default configuration');

export const ATTRIBUTES: Record<string, AttributeConfiguration> & { [DEFAULT]: AttributeConfiguration } = {
  checked: {
    presence: true,
  },
  class: {
    combinator(...properties) {
      const result: Set<string> = new Set;

      const append = (value: any): void => {
        if (typeof value == 'string') {
          for (const split of value.split(/\s+/))
            result.add(split);
        } else if (Array.isArray(value) || value instanceof Set) {
          for (const split of value)
            append(split);
        } else if (typeof value == 'object' && value) {
          for (const [split, state] of value instanceof Map ? value.entries() : Object.entries(value)) {
            if (state)
              append(split);
          }
        } else if (value)
          append(stringify(value));
      };

      for (const property of properties)
        append(property.value);

      return result.size ? {
        type: 'ATTRIBUTE',
        name: properties[0].name!,
        value: result.values().toArray().join(' '),
      } : null;
    },
  },
  key: {
    injector(target, attribute, value) {
      if (attribute in target)
        target.setAttribute(attribute, stringify(value));
    },
  },
  style: {
    combinator(...properties) {
      const result: Record<string, any> = {};

      const append = (value: any): void => {
        if (typeof value == 'string') {
          for (const pair of value.split(/\s*;\s*/)) {
            const match = pair.match(/^\s*(.+)(?<!\\):\s*(.*)\s*$/);

            if (match) {
              const split = match[1].replace(/\\:/g, ':');
              const state = match[2];

              if (CSS.supports(split, state))
                result[split] = state;
            }
          }
        } else if (Array.isArray(value) || value instanceof Set) {
          for (const split of value)
            append(split);
        } else if (typeof value == 'object' && value) {
          for (const [split, state] of value instanceof Map ? value.entries() : Object.entries(value)) {
            if (typeof split == 'string')
              result[split] = state;
          }
        } else if (value)
          append(stringify(value));
      };

      for (const property of properties)
        append(property.value);

      return Object.keys(result).length ? {
        type: 'ATTRIBUTE',
        name: properties[0].name!,
        value: result,
      } : null;
    },
    injector(target, attribute, value) {
      if (typeof value != 'object' || !value)
        throw new Error('Invalid attribute value.');

      const result: Record<string, string> = {};

      for (let [split, state] of value instanceof Map ? value.entries() : Object.entries(value)) {
        if (Array.isArray(state)) {
          for (let substate of state) {
            substate = stringify(substate);

            if (CSS.supports(split, substate))
              result[split] = substate;
          }
        } else {
          state = stringify(state);

          if (CSS.supports(split, state))
            result[split] = state;
        }
      }

      target.setAttribute(attribute, Object.entries(result).map(entry => entry.join(': ')).join('; '));
    },
  },
  value: {
    injector(target, attribute, value) {
      if (attribute in target)
        (target as any)[attribute] = stringify(value);
      else
        target.setAttribute(attribute, stringify(value));
    }
  },
  [DEFAULT]: {
    combinator(...properties) {
      for (const property of properties) {
        return {
          type: property.type,
          name: property.name!,
          value: property.value,
        };
      }

      return null;
    },
    injector(target, attribute, value) {
      if (!this.presence || !!value)
        target.setAttribute(attribute, (this.presence && !!value) ? '' : stringify(value));
    },
  },
};

export const DIRECTIVES: Record<string, DirectiveConfiguration> = {
  bind: {
    symbol: ':',
    validator(_, argument, value) {
      return !!value;
    },
  },
  else: {
    control: 'FLOW',
    validator(_, argument, value) {
      return !argument && !value;
    },
  },
  'else-if': {
    control: 'FLOW',
    validator(_, argument, value) {
      return !argument && !!value;
    },
  },
  for: {
    control: 'LOOP',
    validator(_, argument, value) {
      return !argument && !!value && /^\s*[^\s]+\s*(in|of)\s*[^\s]+\s*$/.test(value.trim);
    }
  },
  if: {
    control: 'FLOW',
    validator(_, argument, value) {
      return !argument && !!value;
    },
  },
  on: {
    symbol: '@',
    validator(_, argument, value) {
      return !!argument || !!value;
    },
  },
  model: {
    validator(scope, argument, value) {
      return (scope == 'ELEMENT' ? !argument : true) && !!value && value.isAccessor;
    },
  },
  slot: {
    symbol: '#',
  },
};

export const ELEMENTS: Record<string, ElementConfiguration> & { [DEFAULT]: ElementConfiguration } = {
  img: {
    sealed: true,
  },
  input: {
    sealed: true,
  },
  [DEFAULT]: {},
};

export const EVENTS: Record<string, EventConfiguration> & { [DEFAULT]: EventConfiguration } = {
  [DEFAULT]: {
    combinator(...properties) {
      for (const property of properties) {
        return {
          type: property.type,
          name: property.name!,
          event: property.event!,
          listener: property.listener,
          modifiers: property.modifiers,
        };
      }

      return null;
    }
  },
};

export function getAttributeConfiguration(name: string): AttributeConfiguration {
  return Object.hasOwn(ATTRIBUTES, name)
    ? {
      ...ATTRIBUTES[DEFAULT],
      ...ATTRIBUTES[name],
    }
    : ATTRIBUTES[DEFAULT];
}

export function getDirectiveConfiguration(name: string): DirectiveConfiguration | null {
  return Object.hasOwn(DIRECTIVES, name) ? DIRECTIVES[name] : null;
}

export function getDirectiveNameFromSymbol(symbol: string): string | null {
  for (const name in DIRECTIVES) {
    if (DIRECTIVES[name].symbol == symbol)
      return name;
  }

  return null;
}

export function getDirectiveSymbols(): string[] {
  return new Set(Object.values(DIRECTIVES)
    .filter(directive => directive.symbol)
    .map(directive => directive.symbol!)).values().toArray();
}

export function getElementConfiguration(tag: string): ElementConfiguration {
  return Object.hasOwn(ELEMENTS, tag)
    ? {
      ...ELEMENTS[DEFAULT],
      ...ELEMENTS[tag],
    }
    : ELEMENTS[DEFAULT];
}

export function getEventConfiguration(name: string): EventConfiguration {
  return Object.hasOwn(EVENTS, name)
    ? {
      ...EVENTS[DEFAULT],
      ...EVENTS[name],
    }
    : EVENTS[DEFAULT];
}
