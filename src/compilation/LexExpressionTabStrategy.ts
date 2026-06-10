import type { LexExecutionOptions, LexExecutionResult, LexStrategy } from './types.ts';

export default class LexExpressionTabStrategy implements LexStrategy {
  readonly priority: number;

  constructor() {
    this.priority = 0;
  }

  execute(source: string, index: number, options: LexExecutionOptions): LexExecutionResult {
    const next = index + 2;
    const value = source.slice(index, next)

    options.switch('EXPRESSION');

    return {
      next,
      token: {
        type: 'EXPRESSION_TAB',
        value,
        source: value,
      },
    };
  }

  matches(source: string, index: number, options: LexExecutionOptions): boolean {
    return options.mode == 'DEFAULT' && source.slice(index).startsWith('{{');
  }
}
