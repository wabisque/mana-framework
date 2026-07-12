import type { AttributeConfiguration, DirectiveConfiguration, ElementConfiguration, EventConfiguration } from '#rendering';

const DEFAULT = Symbol('Default configuration');

export const ATTRIBUTES: Record<string, AttributeConfiguration> & { [DEFAULT]: AttributeConfiguration } = {
  [DEFAULT]: {},
};

export const DIRECTIVES: Record<string, DirectiveConfiguration> = {
  bind: {
    symbol: ':',
    validator: (scope, argument, value) => !!value,
  },
  on: {
    symbol: '@',
    validator: (scope, argument, value) => !!argument || !!value,
  },
  model: {
    validator: (scope, argument, value) => (scope == 'ELEMENT' ? !argument : true) && !!value && value.isAccessor,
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
  [DEFAULT]: {},
};

export function getAttributeConfiguration(name: string): AttributeConfiguration {
  return Object.hasOwn(ATTRIBUTES, name) ? ATTRIBUTES[name] : ATTRIBUTES[DEFAULT];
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
  return Object.hasOwn(ELEMENTS, tag) ? ELEMENTS[tag] : ELEMENTS[DEFAULT];
}

export function getEventConfiguration(name: string): EventConfiguration {
  return Object.hasOwn(EVENTS, name) ? EVENTS[name] : EVENTS[DEFAULT];
}
