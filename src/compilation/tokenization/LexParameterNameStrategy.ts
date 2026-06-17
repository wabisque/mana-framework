import { LexExecutionOptions, LexExecutionResult, LexStrategy } from './types.ts';

export default class LexParameterNameStrategy implements LexStrategy {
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

    return {
      next: index,
      token: {
        type: 'PARAMETER_NAME',
        value: buffer,
        source: buffer,
      },
    };
  }

  matches(source: string, index: number, options: LexExecutionOptions): boolean {
    return options.mode == 'PARAMETER_NAME';
  }
}
