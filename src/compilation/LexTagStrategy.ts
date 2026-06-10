import { isValidPropName, toKebabCase } from '#util';
import type { LexExecutionOptions, LexExecutionResult, LexStrategy } from './types.ts';

export default class LexTagStrategy implements LexStrategy {
  readonly priority: number;

  constructor() {
    this.priority = 1;
  }

  execute(source: string, index: number, options: LexExecutionOptions): LexExecutionResult | null {
    let buffer = '';

    do
      buffer += source[index++];
    while (options.fetch(index)?.constructor == this.constructor && index < source.length);

    if (!buffer)
      return null;

    options.switch('TAG_ATTRIBUTE');

    return {
      next: index,
      token: {
        type: isValidPropName(buffer) ? 'TAG' : 'VOID_TAG',
        value: toKebabCase(buffer),
        source: buffer,
      },
    };
  }

  matches(source: string, index: number, options: LexExecutionOptions): boolean {
    return options.mode == 'TAG';
  }
}
