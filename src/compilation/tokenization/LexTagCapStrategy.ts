import { LexExecutionOptions, LexExecutionResult, LexStrategy } from './types.ts';

export default class LexTagCapStrategy implements LexStrategy {
  private static readonly _MATCH_REGEXP: RegExp = /^\/?>/;

  readonly priority: number;

  constructor() {
    this.priority = 2;
  }

  execute(source: string, index: number, options: LexExecutionOptions): LexExecutionResult {
    const [value] = source.slice(index).match(LexTagCapStrategy._MATCH_REGEXP)!;

    options.switch('DEFAULT');

    return {
      next: index + value.length,
      token: {
        type: value.length <= 1 ? 'TAG_CAP' : 'TAG_SLASHED_CAP',
        value,
        source: value,
      },
    };
  }

  matches(source: string, index: number, options: LexExecutionOptions): boolean {
    return (options.mode == 'TAG' || options.mode == 'PARAMETER_NAME')
      && LexTagCapStrategy._MATCH_REGEXP.test(source.slice(index));
  }
}
