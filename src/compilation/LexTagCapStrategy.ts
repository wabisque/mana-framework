import type { LexExecutionOptions, LexExecutionResult, LexStrategy } from './types.ts';

export default class LexTagCapStrategy implements LexStrategy {
  private static readonly MATCH_REGEXP: RegExp = /^\/?>/;

  readonly priority: number;

  constructor() {
    this.priority = 2;
  }

  execute(source: string, index: number, options: LexExecutionOptions): LexExecutionResult {
    const [value] = source.slice(index).match(LexTagCapStrategy.MATCH_REGEXP)!;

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
    return (options.mode == 'TAG' || options.mode == 'TAG_ATTRIBUTE')
      && LexTagCapStrategy.MATCH_REGEXP.test(source.slice(index));
  }
}
