import type { LexExecutionResult, LexExecutionOptions, LexStrategy } from './types.ts';

export default class LexTextStrategy implements LexStrategy {
  readonly priority: number;

  constructor() {
    this.priority = 0;
  }

  execute(source: string, index: number, options: LexExecutionOptions): LexExecutionResult | null {
    let buffer = '';

    do
      buffer += source[index++] ?? '';
    while (options.fetch(index)?.constructor == this.constructor && index < source.length);

    if (!buffer)
      return null;

    return {
      next: index,
      token: {
        type: 'TEXT',
        value: buffer,
        source: buffer,
      },
    };
  }

  matches(source: string, index: number, options: LexExecutionOptions): boolean {
    return options.mode == 'DEFAULT';
  }
}
