import { LexExecutionOptions, LexExecutionResult, LexStrategy } from './types.ts';

export default class LexParameterAssignmentStrategy implements LexStrategy {
  readonly priority: number;

  constructor() {
    this.priority = 1;
  }

  execute(source: string, index: number, options: LexExecutionOptions): LexExecutionResult {
    const value = source[index];

    options.switch('PARAMETER_VALUE');

    return {
      next: index + value.length,
      token: {
        type: 'PARAMETER_ASSIGNMENT',
        value,
        source: value,
      },
    };
  }

  matches(source: string, index: number, options: LexExecutionOptions): boolean {
    return options.mode == 'PARAMETER_NAME' && source[index] == '=';
  }
}
