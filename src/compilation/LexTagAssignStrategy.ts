import type { LexExecutionOptions, LexExecutionResult, LexStrategy } from './types.ts';

export default class LexTagAssignStrategy implements LexStrategy {
  readonly priority: number;

  constructor() {
    this.priority = 1;
  }

  execute(source: string, index: number, options: LexExecutionOptions): LexExecutionResult {
    const value = source[index];

    options.switch('TAG_VALUE');

    return {
      next: index + value.length,
      token: {
        type: 'TAG_ASSIGN',
        value,
        source: value,
      },
    };
  }

  matches(source: string, index: number, options: LexExecutionOptions): boolean {
    return options.mode == 'TAG_ATTRIBUTE' && source[index] == '=';
  }
}
