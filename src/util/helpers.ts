import { Application } from '#core';
import { CONTEXT_PROXY_SYMBOL } from '#internal/rendering';
import { Computed, Effect, Ref, Signal, type SignalListener, type SignalGetter } from '#reactivity';
import { AttributeAttrContext, AttributeAttrProxiedContext, type ComponentDefinition, type EntityContext, type EntityProxiedContext } from '#rendering';

const ATTRIBUTE_ATTR_CONTEXT_PROXY_HANDLER = {
  has: (target, key) => typeof key == 'string' && Object.hasOwn(target, key),
  get: (target, key) => {
    if (key == CONTEXT_PROXY_SYMBOL)
      return target;

    if (typeof key == 'string')
      return typeof target[key] == 'function' ? target[key]() : target[key];
  },
  set: () => false,
  deleteProperty: () => false,
} satisfies ProxyHandler<AttributeAttrContext>;

const ENTITY_CONTEXT_PROXY_HANDLER = {
  has: (target, key) => typeof key == 'string' && Object.hasOwn(target, key),
  get: (target, key) => {
    if (key == CONTEXT_PROXY_SYMBOL)
      return target;

    if (typeof key == 'string')
      return target[key] instanceof Signal ? target[key].value : target[key];
  },
  set: (target, key, value) => {
    if (typeof key == 'string') {
      if (target[key] instanceof Signal)
        target[key].value = value;
      else if (typeof target[key] != 'function')
        target[key] = value;
    }

    return true;
  },
  deleteProperty: () => false,
} satisfies ProxyHandler<EntityContext>;

const VALID_IDENTIFIER_REGEXP = /^[A-Za-z_$][A-Za-z\d_$]*$/;
const VALID_PROP_NAME_REGEXP = /^[A-Za-z_$][A-Za-z\d_$]*(-[A-Za-z\d_$]+)*$/;

export function createApp(options: ComponentDefinition): Application {
  return new Application(options);
}

export function computed<TValue>(getter: SignalGetter<TValue>): Computed<TValue> {
  return new Computed(getter);
}

export function effect(listener: SignalListener): Effect {
  return new Effect(listener);
}

export function ref<TValue>(value: TValue): Ref<TValue> {
  return new Ref(value);
}

export function isValidIdentifier(string: string): boolean {
  return VALID_IDENTIFIER_REGEXP.test(string);
}

export function isValidPropName(string: string): boolean {
  return VALID_PROP_NAME_REGEXP.test(toKebabCase(string));
}

export function proxifyAttributeAttrContext(context: AttributeAttrContext): AttributeAttrProxiedContext {
  return new Proxy(context, ATTRIBUTE_ATTR_CONTEXT_PROXY_HANDLER) as AttributeAttrProxiedContext;
}

export function proxifyEntityContext<TContext extends EntityContext = any>(context: TContext): EntityProxiedContext<TContext> {
  return new Proxy(context, ENTITY_CONTEXT_PROXY_HANDLER) as EntityProxiedContext<TContext>;
}

export function stringify(value: any): string {
  if (typeof value == 'string')
    return value;

  try {
    return JSON.stringify(value);
  } catch {
    return String(value);
  }
}

export function toCamelCase(string: string): string {
  return string
    .replace(/^[A-Z]/g, $0 => $0.toLowerCase())
    .replace(/[-_\s]+(.)?/g, (_, $1) => $1.toUpperCase());
}

export function toKebabCase(string: string): string {
  return string
    .replace(/^[A-Z]/g, $0 => $0.toLowerCase())
    .replace(/[A-Z]/g, $0 => `-${$0.toLowerCase()}`)
    .replace(/[-_\s]+/g, '-');
}

export function toPascalCase(string: string): string {
  return string
    .replace(/^[a-z]/g, $0 => $0.toUpperCase())
    .replace(/[-_\s]+(.)?/g, (_, $1) => $1.toUpperCase());
}
