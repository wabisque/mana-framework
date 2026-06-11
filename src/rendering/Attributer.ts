import type { ParseAttributeMap } from '#compilation';
import AttributeEventStrategy from './AttributeEventStrategy.ts';
import type { AttributeResult, AttributeStrategy, EntityOptions, EntityProxiedContext } from './types.ts';

export default class Attributer {
  private static readonly strategies: readonly AttributeStrategy[] = [
    new AttributeEventStrategy,
  ];

  private readonly attributes: ParseAttributeMap;
  private readonly context: EntityProxiedContext;
  private done: boolean;
  private readonly fetch: (key: string) => AttributeStrategy | null;
  private readonly result: AttributeResult;

  constructor(options: Pick<EntityOptions, 'attributes' | 'context'>) {
    this.attributes = options.attributes;
    this.context = options.context;

    this.result = {
      props: Object.create(null),
      emits: Object.create(null),
    };
    this.done = false;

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
    if (!this.done) {
      for (const key in this.attributes) {
        const strategy = this.fetch(key);
        const result = strategy
          ? strategy.execute(key, this.attributes[key], this.context)
          : null;

        if (result) {
          switch (result.type) {
            case 'EVENT':
              this.result.emits[result.name] = result.value;
              break;
            case 'PROP':
              this.result.props[result.name] = result.value;
              break;
          }
        }
      }

      this.done = true;
    }

    return this.result;
  }
}
