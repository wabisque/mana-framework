import type { Setter } from '#!';
import type { AttributePropertyEntry, ModelPropertyEntry } from '#engine';
import type { DirectiveModifiers } from '#entity';
import { extractIteration } from '#internal/code';
import type {
  ArtefactConfiguration,
  AttributeConfiguration,
  DirectiveConfiguration,
  ElementConfiguration,
  EventConfiguration,
} from '#rendering';
import { stringify } from '#util';

const DEFAULT = Symbol('default');

export const ARTEFACTS: Record<string, ArtefactConfiguration> = {
  script: {
    type: 'SCRIPT',
    raw: true,
  },
  style: {
    type: 'STYLE',
    raw: true,
  },
  template: {
    type: 'FRAGMENT',
  },
};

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

      if (!result.size)
        return null;

      const value = [...result].join(' ');

      switch (properties[0].type) {
        case 'ATTRIBUTE':
          return {
            type: 'ATTRIBUTE',
            name: properties[0].name!,
            value,
          };
        case 'MODEL':
          return {
            type: 'MODEL',
            name: properties[0].name!,
            value,
            setter: properties[0].setter,
            modifiers: properties[0].modifiers,
          };
      }
    },
  },
  'false-value': {
    injector(target, attribute, value) {
      if (!getElementConfiguration(target.tagName.toLowerCase()).model || !!value)
        target.setAttribute(attribute, stringify(value));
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
      const result: Map<string, any> = new Map;

      const append = (value: any): void => {
        if (typeof value == 'string') {
          for (const pair of value.split(/\s*;\s*/)) {
            const match = pair.match(/^\s*(.+)(?<!\\):\s*(.*)\s*$/);

            if (match) {
              const split = match[1].replace(/\\:/g, ':');
              const state = match[2];

              if (CSS.supports(split, state))
                result.set(split, state);
            }
          }
        } else if (Array.isArray(value) || value instanceof Set) {
          for (const split of value)
            append(split);
        } else if (typeof value == 'object' && value) {
          for (const [split, state] of value instanceof Map ? value.entries() : Object.entries(value)) {
            if (typeof split == 'string')
              result.set(split, state);
          }
        } else if (value)
          append(stringify(value));
      };

      for (const property of properties)
        append(property.value);

      if (!result.size)
        return null;

      const value = Object.fromEntries(result);

      switch (properties[0].type) {
        case 'ATTRIBUTE':
          return {
            type: 'ATTRIBUTE',
            name: properties[0].name!,
            value,
          };
        case 'MODEL':
          return {
            type: 'MODEL',
            name: properties[0].name!,
            value,
            setter: properties[0].setter,
            modifiers: properties[0].modifiers,
          };
      }
    },
    injector(target, attribute, value) {
      if (typeof value != 'object' || !value)
        throw new Error('Invalid attribute value.');

      for (let [split, state] of value instanceof Map ? value.entries() : Object.entries(value)) {
        if (Array.isArray(state)) {
          for (let substate of state) {
            substate = stringify(substate);

            if (CSS.supports(split, substate) || (split in target.style))
              target.style[split] = substate;
          }
        } else {
          state = stringify(state);

          if (CSS.supports(split, state) || (split in target.style))
            target.style[split] = state;
        }
      }
    },
  },
  'true-value': {
    injector(target, attribute, value) {
      if (!getElementConfiguration(target.tagName.toLowerCase()).model || !!value)
        target.setAttribute(attribute, stringify(value));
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
          name: property.name,
          value: property.value,
          ...property.type == 'MODEL'
            ? { setter: property.setter, modifiers: property.modifiers }
            : undefined,
        } as AttributePropertyEntry | ModelPropertyEntry;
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
    control: 'SELECTION',
    validator(_, argument, value) {
      return !argument && !value;
    },
  },
  'else-if': {
    control: 'SELECTION',
    validator(_, argument, value) {
      return !argument && !!value;
    },
  },
  for: {
    control: 'ITERATION',
    validator(_, argument, value) {
      return !argument && !!value && !!extractIteration(value);
    }
  },
  if: {
    control: 'SELECTION',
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
    model: {
      action(event: Event, element: HTMLElement, setter: Setter<any>, modifiers: DirectiveModifiers): void {
        if (!(element instanceof HTMLInputElement) || event.type != 'change' && event.type != 'input')
          return;

        switch (element.type) {
          default:
            if (event.type == 'input')
              setter(element.value);
        }
      },
      effect(element: HTMLElement, value: any): void {
        if (!(element instanceof HTMLInputElement))
          return;

        switch (element.type) {
          default:
            if (value !== element.value)
              element.value = stringify(value);
        }
      },
    },
  },
  [DEFAULT]: {},
};

export const EVENTS: Record<string, EventConfiguration> & { [DEFAULT]: EventConfiguration } = {
  [DEFAULT]: {
    combinator(...event) {
      for (const property of event) {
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

export function getArtefactConfiguration(name: string): ArtefactConfiguration | null {
  return Object.hasOwn(ARTEFACTS, name) ? ARTEFACTS[name] : null;
}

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
