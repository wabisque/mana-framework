import { CONTEXT_PROXY_SYMBOL } from '#internal/rendering';
import { Signal } from '#reactivity';
import { EntityContext, EntityProxiedContext } from '#rendering/entity';
import { AttributeContext, AttributeProxiedContext } from './types.ts';

const ATTRIBUTE_CONTEXT_PROXY_HANDLER = {
  has: (target, key) => typeof key == 'string' && Object.hasOwn(target, key),
  get: (target, key) => {
    if (key == CONTEXT_PROXY_SYMBOL)
      return target;

    if (typeof key == 'string')
      return target[key]?.();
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

export function proxifyAttributeContext<TContext extends AttributeContext = any>(context: TContext): AttributeProxiedContext<TContext> {
  return new Proxy(context, ATTRIBUTE_CONTEXT_PROXY_HANDLER) as AttributeProxiedContext<TContext>;
}

export function proxifyEntityContext<TContext extends EntityContext = any>(context: TContext): EntityProxiedContext<TContext> {
  return new Proxy(context, ENTITY_CONTEXT_PROXY_HANDLER) as EntityProxiedContext<TContext>;
}
