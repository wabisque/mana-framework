import { LexExecutionOptions, LexExecutionResult, LexStrategy } from './types.ts';

export default class LexTagTabStrategy implements LexStrategy {
  private static readonly _MATCH_REGEXP: RegExp = /^<\/?/;

  readonly priority: number;

  constructor() {
    this.priority = 1;
  }

  execute(source: string, index: number, options: LexExecutionOptions): LexExecutionResult {
    const [value] = source.slice(index).match(LexTagTabStrategy._MATCH_REGEXP)!;

    options.switch('TAG');

    return {
      next: index + value.length,
      token: {
        type: value.length <= 1 ? 'TAG_TAB' : 'TAG_SLASHED_TAB',
        value,
        source: value,
      },
    };
  }

  matches(source: string, index: number, options: LexExecutionOptions): boolean {
    return options.mode == 'DEFAULT' && LexTagTabStrategy._MATCH_REGEXP.test(source.slice(index));
  }
}
