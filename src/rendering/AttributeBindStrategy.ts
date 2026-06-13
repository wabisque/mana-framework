import { toKebabCase } from '#util';
import type { AttributeAttrPair, AttributeStrategy, EntityProxiedContext } from './types.ts';

export default class AttributeBindStrategy implements AttributeStrategy {
  private static readonly MATCH_REGEXP: RegExp = /^(?:m-bind)?(?::)([^.[]+)(?:\.(.+))?$/;

  readonly priority: number;

  constructor() {
    this.priority = 1;
  }

  execute(key: string, value: string, context: EntityProxiedContext): AttributeAttrPair {
    value = value.trim();

    const match = key.match(AttributeBindStrategy.MATCH_REGEXP)!;

    return {
      type: 'ATTR',
      name: toKebabCase(match[1]),
      value: new Function(`with (this) return (${value});`).apply(context),
    };
  }

  matches(key: string): boolean {
    return AttributeBindStrategy.MATCH_REGEXP.test(key);
  }
}
