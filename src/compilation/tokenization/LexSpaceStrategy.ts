import { LexExecutionOptions, LexExecutionResult, LexStrategy } from './types.ts';

export default class LexSpaceStrategy implements LexStrategy {
  private static readonly _MATCH_REGEXP: RegExp = /^\s+/;

  readonly priority: number;

  constructor() {
    this.priority = 1;
  }

  execute(source: string, index: number, options: LexExecutionOptions): LexExecutionResult {
    const [value] = source.slice(index).match(LexSpaceStrategy._MATCH_REGEXP)!;

    if (options.mode == 'TAG')
      options.switch('PARAMETER_NAME');

    return {
      next: index + value.length,
      token: {
        type: 'SPACE',
        value: ' ',
        source: value,
      },
    };
  }

  matches(source: string, index: number, options: LexExecutionOptions): boolean {
    return (options.mode == 'TAG' || options.mode == 'PARAMETER_NAME' || options.mode == 'PARAMETER_VALUE')
      && LexSpaceStrategy._MATCH_REGEXP.test(source.slice(index));
  }
}
