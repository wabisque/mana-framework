import { CONTEXT_PROXY_SYMBOL } from '#internal/rendering';
import { isValidIdentifier, toKebabCase } from '#util';
import type { AttributeEventPair, AttributeStrategy, EntityProxiedContext } from './types.ts';

type FunctionCheckMode = 'ARROW' | 'ARROW_ARGS' | 'ARROW_BODY' | 'ARROW_COMMENT' | 'ARROW_COMMENT_ARGS' | 'ARROW_END' | 'FUNCTION' | 'FUNCTION_ARGS' | 'FUNCTION_BODY' | 'FUNCTION_COMMENT' | 'FUNCTION_COMMENT_ARGS' | 'FUNCTION_END' | 'FUNCTION_NAME' | 'FUNCTION_SCOPE' | 'START';

export default class AttributeEventStrategy implements AttributeStrategy {
  private static readonly MATCH_REGEXP: RegExp = /^(?:m-on:|@)([^.[]+)(?:\.(.*))?$/;

  private static readonly CHECK_ALL_BRACE_REGEXP: RegExp = /^[{[('"`]/;
  private static readonly CHECK_BRACKET_BRACE_REGEXP: RegExp = /^[{[(]/;
  private static readonly CHECK_ESCAPE_REGEXP: RegExp = /^\\./;
  private static readonly CHECK_STRING_BRACE_REGEXP: RegExp = /^['"`]/;

  private static readonly CHECK_ARROW_REGEXP: RegExp = /^\s*=>\s*(?=[^;])/;
  private static readonly CHECK_FUNCTION_REGEXP: RegExp = /^function\s*(?=[A-Za-z_$(])/;
  private static readonly CHECK_FUNCTION_NAME_REGEXP: RegExp = /^[A-Za-z_$][A-Za-z\d_$]\s*(?=[(])/;
  private static readonly CHECK_SPACE_REGEXP: RegExp = /^\s+/;

  private static readonly CHECK_BRACE_ENDS = {
    '}': '{',
    ']': '[',
    ')': '(',
  } as const;

  readonly priority: number;

  constructor() {
    this.priority = 1;
  }

  execute(key: string, value: string, context: EntityProxiedContext): AttributeEventPair {
    value = value.trim();

    const [, name, rest] = key.match(AttributeEventStrategy.MATCH_REGEXP)!;
    const modifiers = rest.split('.').filter(Boolean);
    const callback: EventListener | null = !value ? null
      : (isValidIdentifier(value) && typeof context[CONTEXT_PROXY_SYMBOL][value] == 'function' ? context[value]
        : new Function(`with (this) return ${this.isFunctionExpression(value) ? `(${value});`
          : `function($event) { ${value} };`}`).apply(context));

    return {
      type: 'EVENT',
      name: toKebabCase(name),
      value: function (event) {
        if (modifiers.includes('stop'))
          event.stopPropagation();

        if (modifiers.includes('prevent'))
          event.preventDefault();

        if (modifiers.includes('self') && event.target != event.currentTarget)
          return;

        return callback?.call(this, event);
      },
    };
  }

  matches(key: string): boolean {
    return AttributeEventStrategy.MATCH_REGEXP.test(key);
  }

  private isFunctionExpression(value: string) {
    let mode: FunctionCheckMode = 'START';
    let index = 0;
    let braces = '';

    do {
      const brace = braces.at(-1) ?? '';
      const slice = value.slice(index++);

      switch (mode) {
        case 'START':
          if (AttributeEventStrategy.CHECK_FUNCTION_REGEXP.test(slice)) {
            const [match] = slice.match(AttributeEventStrategy.CHECK_FUNCTION_REGEXP)!;

            mode = 'FUNCTION';
            index += match.length - 1;
          } else if (AttributeEventStrategy.CHECK_SPACE_REGEXP.test(slice)) {
            const [match] = slice.match(AttributeEventStrategy.CHECK_SPACE_REGEXP)!;

            index += match.length - 1;
          } else if (slice.startsWith('(')) {
            mode = 'ARROW_ARGS';
            braces += '(';
          } else
            return false;

          break;
        case 'FUNCTION':
        case 'FUNCTION_NAME':
          if (slice.startsWith('(')) {
            mode = 'FUNCTION_ARGS';
            braces += '(';
          } else if (mode == 'FUNCTION' && AttributeEventStrategy.CHECK_FUNCTION_NAME_REGEXP.test(slice)) {
            const [match] = slice.match(AttributeEventStrategy.CHECK_FUNCTION_NAME_REGEXP)!;

            mode = 'FUNCTION_NAME';
            index += match.length - 1;
          } else
            return false;

          break;
        case 'ARROW_ARGS':
        case 'ARROW_BODY':
        case 'FUNCTION_ARGS':
        case 'FUNCTION_SCOPE':
          if (!brace || AttributeEventStrategy.CHECK_BRACKET_BRACE_REGEXP.test(brace)) {
            if (AttributeEventStrategy.CHECK_ALL_BRACE_REGEXP.test(slice))
              braces += slice[0];
            else if (brace && brace == AttributeEventStrategy.CHECK_BRACE_ENDS[slice[0] as keyof typeof AttributeEventStrategy.CHECK_BRACE_ENDS]) {
              braces = braces.slice(0, -1);

              if (!braces) {
                mode = mode == 'ARROW_ARGS' ? 'ARROW'
                  : (mode == 'ARROW_BODY' ? 'ARROW_END'
                    : (mode == 'FUNCTION_ARGS' ? 'FUNCTION_BODY' : 'FUNCTION_END'));
              }
            } else if (slice.startsWith('/*')) {
              index++;
              mode = mode == 'ARROW_ARGS' ? 'ARROW_COMMENT_ARGS'
                : (mode == 'ARROW_BODY' ? 'ARROW_COMMENT'
                  : (mode == 'FUNCTION_ARGS' ? 'FUNCTION_COMMENT_ARGS' : 'FUNCTION_COMMENT'));
            }
          } else if (AttributeEventStrategy.CHECK_STRING_BRACE_REGEXP.test(brace)) {
            if (slice.startsWith(brace))
              braces = braces.slice(0, -1);
            else if (AttributeEventStrategy.CHECK_ESCAPE_REGEXP.test(slice)) {
              index++;
            } else if (brace == '`' && slice.startsWith('${')) {
              index++;
              braces += '{';
            }
          }

          break;
        case 'ARROW_COMMENT':
        case 'ARROW_COMMENT_ARGS':
        case 'FUNCTION_COMMENT':
        case 'FUNCTION_COMMENT_ARGS':
          if (slice.startsWith('*/')) {
            index++;
            mode = mode == 'ARROW_COMMENT' ? 'ARROW_BODY'
              : (mode == 'ARROW_COMMENT_ARGS' ? 'ARROW_COMMENT_ARGS'
                : (mode == 'FUNCTION_COMMENT' ? 'FUNCTION_SCOPE' : 'FUNCTION_ARGS'));
          }

          break;
        case 'ARROW':
          if (AttributeEventStrategy.CHECK_ARROW_REGEXP.test(slice)) {
            const [match] = slice.match(AttributeEventStrategy.CHECK_ARROW_REGEXP)!;

            mode = 'ARROW_BODY';
            index += match.length - 1;
          } else
            return false;

          break;
        case 'FUNCTION_BODY':
          if (slice.startsWith('{')) {
            mode = 'FUNCTION_SCOPE';
            braces += '{';
          } else if (AttributeEventStrategy.CHECK_SPACE_REGEXP.test(slice)) {
            const [match] = slice.match(AttributeEventStrategy.CHECK_SPACE_REGEXP)!;

            index += match.length - 1;
          } else
            return false;

          break;
        case 'ARROW_END':
        case 'FUNCTION_END':
          if (AttributeEventStrategy.CHECK_SPACE_REGEXP.test(slice)) {
            const [match] = slice.match(AttributeEventStrategy.CHECK_SPACE_REGEXP)!;

            index += match.length - 1;
          } else
            return false;
      }
    } while (index < value.length);

    return !braces;
  }
}
