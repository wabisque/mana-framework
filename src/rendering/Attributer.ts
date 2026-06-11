import AttributeEventStrategy from './AttributeEventStrategy.ts';
import type { AttributeResult, AttributeStrategy, EntityProxiedContext } from './types.ts';

export default class Attributer {
  private static readonly strategies: readonly AttributeStrategy[] = [
    new AttributeEventStrategy,
  ];

  private readonly attributes: Record<string, string>;
  private readonly context: EntityProxiedContext;
  private done: boolean;
  private readonly fetch: (key: string) => AttributeStrategy | null;
  private readonly result: AttributeResult;

  constructor(attributes: Record<string, string>, context: EntityProxiedContext) {
    this.attributes = attributes;
    this.context = context;

    this.result = {
      props: Object.create(null),
      events: Object.create(null),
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
              this.result.events[result.name] = result.value;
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
