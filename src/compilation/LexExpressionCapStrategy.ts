import type { LexExecutionOptions, LexExecutionResult, LexStrategy } from './types.ts';

export default class LexExpressionCapStrategy implements LexStrategy {
  readonly priority: number;

  constructor() {
    this.priority = 0;
  }

  execute(source: string, index: number, options: LexExecutionOptions): LexExecutionResult | null {
    options.switch('DEFAULT');

    return {
      next: index + 2,
      token: {
        type: 'EXPRESSION_CAP',
        value: '}}',
      },
    };
  }

  matches(source: string, index: number, options: LexExecutionOptions): boolean {
    return options.mode == 'EXPRESSION' && source.slice(index).startsWith('}}');
  }
}
