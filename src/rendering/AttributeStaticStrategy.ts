import type { AttributeAttrPair, AttributeStrategy } from './types.ts';

export default class AttributeStaticStrategy implements AttributeStrategy {
  readonly priority: number;

  constructor() {
    this.priority = 0;
  }

  execute(key: string, value: string): AttributeAttrPair {
    return {
      type: 'ATTR',
      name: key,
      value,
    };
  }

  matches(): boolean {
    return true;
  }
}
