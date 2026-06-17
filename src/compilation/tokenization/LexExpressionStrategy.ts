import { LexExecutionOptions, LexExecutionResult, LexStrategy } from './types.ts';

type ExecutionMode = 'COMMENTING' | 'DEFAULT';

export default class LexExpressionStrategy implements LexStrategy {
  private static readonly _ALL_BRACE_REGEXP: RegExp = /^[{[('"`]/;
  private static readonly _BRACKET_BRACE_REGEXP: RegExp = /^[{[(]/;
  private static readonly _ESCAPE_REGEXP: RegExp = /^\\./;
  private static readonly _STRING_BRACE_REGEXP: RegExp = /^['"`]/;

  private static readonly _BRACE_ENDS = {
    '}': '{',
    ']': '[',
    ')': '(',
  } as const;

  readonly priority: number;

  constructor() {
    this.priority = 0;
  }

  execute(source: string, index: number, options: LexExecutionOptions): LexExecutionResult | null {
    let buffer = '';
    let braces = '';
    let mode: ExecutionMode = 'DEFAULT';

    do {
      const brace = braces.at(-1) ?? '';
      const slice = source.slice(index++);

      buffer += slice[0];

      switch (mode) {
        case 'DEFAULT':
          if (!brace || LexExpressionStrategy._BRACKET_BRACE_REGEXP.test(brace)) {
            if (LexExpressionStrategy._ALL_BRACE_REGEXP.test(slice))
              braces += slice[0];
            else if (brace && brace == LexExpressionStrategy._BRACE_ENDS[slice[0] as keyof typeof LexExpressionStrategy._BRACE_ENDS])
              braces = braces.slice(0, -1);
            else if (slice.startsWith('/*')) {
              buffer += slice[1];
              index++;
              mode = 'COMMENTING';
            }
          } else if (LexExpressionStrategy._STRING_BRACE_REGEXP.test(brace)) {
            if (slice.startsWith(brace))
              braces = braces.slice(0, -1);
            else if (LexExpressionStrategy._ESCAPE_REGEXP.test(slice)) {
              buffer += slice.slice(1, 2);
              index++;
            } else if (brace == '`' && slice.startsWith('${')) {
              buffer += slice.slice(1, 2);
              index++;
              braces += '{';
            }
          }

          break;
        case 'COMMENTING':
          if (slice.startsWith('*/')) {
            buffer += slice.slice(1, 2);
            index++;
            mode = 'DEFAULT';
          }
      }
    } while ((mode != 'DEFAULT'
      || braces
      || options.fetch(index)?.constructor == this.constructor)
      && index < source.length);

    if (!buffer || mode != 'DEFAULT' || braces)
      return null;

    return {
      next: index,
      token: {
        type: 'EXPRESSION',
        value: buffer.trim(),
        source: buffer,
      },
    };
  }

  matches(source: string, index: number, options: LexExecutionOptions): boolean {
    return options.mode == 'EXPRESSION';
  }
}
