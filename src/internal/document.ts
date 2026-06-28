import { AttributeConfiguration, ElementConfiguration } from '#core';
import { stringify } from '#util';

export const ATTRIBUTE_CONFIGURATION_MAP: Record<string, AttributeConfiguration> = {
  checked: {
    presence: true,
  },
  class: {
    compound: true,
    transform: (() => {
      const APPEND_REGEXES = [
        /\s+/,
      ] as const;

      const append = (value: any, set: Set<string>): void => {
        if (typeof value == 'string') {
          for (const split of value.split(APPEND_REGEXES[0]))
            set.add(split);
        } else if (Array.isArray(value) || value instanceof Set) {
          for (const split of value)
            append(split, set);
        } else if (typeof value == 'object' && value) {
          for (const [split, state] of value instanceof Map ? value.entries() : Object.entries(value)) {
            if (state)
              append(split, set);
          }
        } else if (value)
          append(stringify(value), set);
      };

      return values => {
        const set = new Set<string>();

        for (const value of values)
          append(value, set);

        return set.size ? set.values().toArray().join(' ') : null;
      };
    })(),
  },
  style: {
    compound: true,
    render: (target, value) => {
      if (typeof value != 'object' || !value)
        throw new Error('Invalid attribute value');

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

      target.setAttribute('style', Object.entries(result).map(entry => entry.join(': ')).join('; '));
    },
    transform: (() => {
      const APPEND_REGEXES = [
        /\s*;\s*/,
        /^\s*(.+)(?<!\\):\s*(.*)\s*$/,
        /\\:/g,
      ] as const;

      const append = (value: any, map: Record<string, any>): void => {
        if (typeof value == 'string') {
          for (const pair of value.split(APPEND_REGEXES[0])) {
            const match = pair.match(APPEND_REGEXES[1]);

            if (match) {
              const split = match[1].replace(APPEND_REGEXES[2], ':');
              const state = match[2];

              if (CSS.supports(split, state))
                map[split] = state;
            }
          }
        } else if (Array.isArray(value) || value instanceof Set) {
          for (const split of value)
            append(split, map);
        } else if (typeof value == 'object' && value) {
          for (const [split, state] of value instanceof Map ? value.entries() : Object.entries(value)) {
            if (typeof split == 'string')
              map[split] = state;
          }
        } else if (value)
          append(stringify(value), map);
      };

      return values => {
        const map: Record<string, any> = {};

        for (const value of values)
          append(value, map);

        return Object.keys(map).length ? map : null;
      };
    })(),
  },
  value: {
    render: (target, value) => {
      if ('value' in target)
        target.value = stringify(value);
      else
        target.setAttribute('value', stringify(value));
    }
  }
};

export const DIRECTIVE_SHORTHANDS: Record<string, string> = {
  ':': 'bind',
  '@': 'on',
  '#': 'slot',
};

export const ELEMENT_CONFIGURATION_MAP: Record<string, ElementConfiguration> = {
  input: {
    empty: true,
    model: (type) => {
      switch (type) {
        case 'checkbox':
        case 'radio':
          return { attribute: 'checked', event: 'change' };
        default:
          return { attribute: 'value', event: 'input' };
      }
    },
  },
  textarea: {
    model: {
      attribute: 'value',
      event: 'input',
    },
  },
  select: {
    model: {
      attribute: 'value',
      event: 'change',
    },
  },
};

export function attributeDefaultRenderer(target: Element, name: string, value: any): void {
  if (ATTRIBUTE_CONFIGURATION_MAP[name]?.presence && !value)
    target.removeAttribute(name);
  else
    target.setAttribute(name, ATTRIBUTE_CONFIGURATION_MAP[name]?.presence ? '' : stringify(value));
}

export function attributeDefaultTransform(name: string, values: any[]): any {
  if (!ATTRIBUTE_CONFIGURATION_MAP[name]?.compound && values.length > 1)
    throw new Error('Invalid attribute value.');

  if (!values.length)
    return null;

  return values.length == 1 ? values[0] : values;
}
