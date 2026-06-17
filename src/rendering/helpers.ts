import { CONTEXT_PROXY_SYMBOL } from '#internal/rendering';
import { Signal } from '#reactivity';
import { EntityContext, EntityProxiedContext } from '#rendering/entity';
import { stringify } from '#util';
import { AttributeContext, AttributeProxiedContext } from './types.ts';

function resolveAttrValue(value: any, map: boolean = false): string {
  const result: string[] = [];

  if (typeof value == 'string')
    result.push(value);
  else if (Array.isArray(value)) {
    for (const item of value)
      result.push(resolveAttrValue(item, map));
  } else if (typeof value == 'object' && value) {
    for (const key in value)
      result.push(map ? `${key}: ${stringify(value[key])}` : `${value[key] ? key : ''}`);
  }

  return result
    .filter(Boolean)
    .join(map ? '; ' : ' ');
}

const ATTRIBUTE_CONTEXT_PROXY_HANDLER = {
  has: (target, key) => typeof key == 'string' && Object.hasOwn(target, key),
  get: (target, key) => {
    if (key == CONTEXT_PROXY_SYMBOL)
      return target;

    if (typeof key == 'string' && Object.hasOwn(target, key)) {
      const found = target[key];

      if (Array.isArray(found)) {
        return resolveAttrValue(
          found.map(attribute => {
            switch (attribute.type) {
              case 'BINDING':
                return attribute.value();
              case 'PLAIN':
                return attribute.value;
            }
          }),
          key == 'style'
        );
      } else if (found) {
        switch (found.type) {
          case 'PLAIN':
            return found.value;
          case 'BINDING':
            return found.value();
        }
      }
    }
  },
  set: () => false,
  deleteProperty: () => false,
} satisfies ProxyHandler<AttributeContext>;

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

export function proxifyAttributeContext<TContext extends AttributeContext = any>(attributes: TContext): AttributeProxiedContext<TContext> {
  return new Proxy(attributes, ATTRIBUTE_CONTEXT_PROXY_HANDLER) as AttributeProxiedContext<TContext>;
}

export function proxifyEntityContext<TContext extends EntityContext = any>(context: TContext): EntityProxiedContext<TContext> {
  return new Proxy(context, ENTITY_CONTEXT_PROXY_HANDLER) as EntityProxiedContext<TContext>;
}
