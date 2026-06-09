import type { LexExecutionOptions, LexExecutionResult, LexStrategy } from './types.ts';

export default class LexExpressionTabStrategy implements LexStrategy {
  readonly priority: number;

  constructor() {
    this.priority = 0;
  }

  execute(source: string, index: number, options: LexExecutionOptions): LexExecutionResult | null {
    options.switch('EXPRESSION');

    return {
      next: index + 2,
      token: {
        type: 'EXPRESSION_TAB',
        value: '{{',
      },
    };
  }

  matches(source: string, index: number, options: LexExecutionOptions): boolean {
    return options.mode == 'DEFAULT' && source.slice(index).startsWith('{{');
  }
}
