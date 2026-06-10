import type { LexExecutionOptions, LexExecutionResult, LexStrategy } from './types.ts';

export default class LexTagSpaceStrategy implements LexStrategy {
  private static readonly MATCH_REGEXP: RegExp = /^\s+/;

  readonly priority: number;

  constructor() {
    this.priority = 1;
  }

  execute(source: string, index: number, options: LexExecutionOptions): LexExecutionResult {
    const [value] = source.slice(index).match(LexTagSpaceStrategy.MATCH_REGEXP)!;

    if (options.mode == 'TAG')
      options.switch('TAG_ATTRIBUTE');

    return {
      next: index + value.length,
      token: {
        type: 'TAG_SPACE',
        value: ' ',
        source: value,
      },
    };
  }

  matches(source: string, index: number, options: LexExecutionOptions): boolean {
    return (options.mode == 'TAG' || options.mode == 'TAG_ATTRIBUTE' || options.mode == 'TAG_VALUE')
      && LexTagSpaceStrategy.MATCH_REGEXP.test(source.slice(index));
  }
}
