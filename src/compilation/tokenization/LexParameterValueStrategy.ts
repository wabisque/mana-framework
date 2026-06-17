import { LexExecutionOptions, LexExecutionResult, LexStrategy } from './types.ts';

type ExecutionMode = 'COMMENTING' | 'DEFAULT';

export default class LexParameterValueStrategy implements LexStrategy {
  private static readonly _MATCH_REGEXP: RegExp = /^['"]/;

  private static readonly _ALL_BRACE_REGEXP: RegExp = /^[{[('"`]/;
  private static readonly _BRACKET_BRACE_REGEXP: RegExp = /^[{[(]/;
  private static readonly _ESCAPE_REGEXP: RegExp = /^\\./;
  private static readonly _STRING_BRACE_REGEXP: RegExp = /^['"`]/;

  private static readonly BRACE_ENDS = {
    '}': '{',
    ']': '[',
    ')': '(',
  } as const;

  readonly priority: number;

  constructor() {
    this.priority = 1;
  }

  execute(source: string, index: number, options: LexExecutionOptions): LexExecutionResult | null {
    let marker = source[index++];
    let buffer = marker;
    let braces = '';
    let mode: ExecutionMode = 'DEFAULT';

    loop: do {
      const brace = braces.at(-1) ?? '';
      const slice = source.slice(index++);

      buffer += slice[0] ?? '';

      switch (mode) {
        case 'DEFAULT':
          if (!brace || LexParameterValueStrategy._BRACKET_BRACE_REGEXP.test(brace)) {
            if (!brace && slice.startsWith(marker))
              break loop;

            if (LexParameterValueStrategy._ALL_BRACE_REGEXP.test(slice))
              braces += slice[0];
            else if (brace && brace == LexParameterValueStrategy.BRACE_ENDS[slice[0] as keyof typeof LexParameterValueStrategy.BRACE_ENDS])
              braces = braces.slice(0, -1);
            else if (source.slice(index).startsWith('/*')) {
              buffer += slice.slice(1, 2);
              index++;
              mode = 'COMMENTING';
            }
          } else if (LexParameterValueStrategy._STRING_BRACE_REGEXP.test(brace)) {
            if (slice.startsWith(brace))
              braces = braces.slice(0, -1);
            else if (LexParameterValueStrategy._ESCAPE_REGEXP.test(slice)) {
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
    } while (index < source.length);

    options.switch('PARAMETER_NAME');

    if (!buffer || mode != 'DEFAULT' || braces)
      return null;

    const valid = buffer.startsWith(marker) && buffer.endsWith(marker);

    return {
      next: index,
      token: {
        type: valid ? 'TAG_VALUE' : 'VOID_PARAMETER_VALUE',
        value: valid ? buffer.slice(1, -1) : buffer,
        source: buffer,
      },
    };
  }

  matches(source: string, index: number, options: LexExecutionOptions): boolean {
    return (options.mode == 'PARAMETER_NAME' || options.mode == 'PARAMETER_VALUE')
      && LexParameterValueStrategy._MATCH_REGEXP.test(source.slice(index));
  }
}
