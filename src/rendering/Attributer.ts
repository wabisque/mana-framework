import type { ParseAttributeMap } from '#compilation';
import { proxifyAttributeAttrContext } from '#util';
import AttributeBindStrategy from './AttributeBindStrategy.ts';
import AttributeEventStrategy from './AttributeEventStrategy.ts';
import AttributeStaticStrategy from './AttributeStaticStrategy.ts';
import type { AttributeAttrContext, AttributeEventContext, AttributeResult, AttributeStrategy, EntityOptions, EntityProxiedContext } from './types.ts';

export default class Attributer {
  private static readonly strategies: readonly AttributeStrategy[] = [
    new AttributeBindStrategy,
    new AttributeEventStrategy,
    new AttributeStaticStrategy,
  ];

  private readonly attributes: ParseAttributeMap;
  private readonly context: EntityProxiedContext;
  private readonly fetch: (key: string) => AttributeStrategy | null;
  private result?: AttributeResult;

  constructor(options: Pick<EntityOptions, 'attributes' | 'context'>) {
    this.attributes = options.attributes;
    this.context = options.context;

    this.fetch = (key: string) => {
      let found: AttributeStrategy | null = null;

      for (const strategy of Attributer.strategies) {
        if ((!found || found.priority >= 0 && (strategy.priority > found.priority || strategy.priority < 0)) && strategy.matches(key, this.attributes[key], this.context)) {
          found = strategy;
        }
      }

      return found;
    };
  }

  process(): AttributeResult {
    if (!this.result) {
      const attrs: AttributeAttrContext = {};
      const events: AttributeEventContext = {};

      for (const key in this.attributes) {
        const strategy = this.fetch(key);
        const result = strategy
          ? strategy.execute(key, this.attributes[key], this.context)
          : null;

        if (result) {
          switch (result.type) {
            case 'ATTR':
              attrs[result.name] = result.value;
              break;
            case 'EVENT':
              events[result.name] = result.value;
              break;
          }
        }
      }

      this.result = {
        attrs: proxifyAttributeAttrContext(attrs),
        events,
      };
    }

    return this.result;
  }
}
