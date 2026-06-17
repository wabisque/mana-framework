type FunctionCheckMode = 'ARROW' | 'ARROW_ARGS' | 'ARROW_BODY' | 'ARROW_COMMENT' | 'ARROW_COMMENT_ARGS' | 'ARROW_END' | 'FUNCTION' | 'FUNCTION_ARGS' | 'FUNCTION_BODY' | 'FUNCTION_COMMENT' | 'FUNCTION_COMMENT_ARGS' | 'FUNCTION_END' | 'FUNCTION_NAME' | 'FUNCTION_SCOPE' | 'START';

const FUNCTION_EXPRESSION_ALL_BRACE_REGEXP = /^[{[('"`]/;
const FUNCTION_EXPRESSION_BRACKET_BRACE_REGEXP = /^[{[(]/;
const FUNCTION_EXPRESSION_ESCAPE_REGEXP = /^\\./;
const FUNCTION_EXPRESSION_STRING_BRACE_REGEXP = /^['"`]/;

const FUNCTION_EXPRESSION_ARROW_REGEXP = /^\s*=>\s*(?=[^;])/;
const FUNCTION_EXPRESSION_FUNCTION_REGEXP = /^function\s*(?=[A-Za-z_$(])/;
const FUNCTION_EXPRESSION_FUNCTION_NAME_REGEXP = /^[A-Za-z_$][A-Za-z\d_$]\s*(?=[(])/;
const FUNCTION_EXPRESSION_SPACE_REGEXP = /^\s+/;

const FUNCTION_EXPRESSION_BRACE_ENDS = {
  '}': '{',
  ']': '[',
  ')': '(',
} as const;

const VALID_ACCESSOR_REGEXP = /^(?:[A-Za-z_$][A-Za-z\d_$]*)(?:\.[A-Za-z_$][A-Za-z\d_$]*|\[.+\])*$/;
const VALID_IDENTIFIER_REGEXP = /^[A-Za-z_$][A-Za-z\d_$]*$/;
const VALID_PROP_NAME_REGEXP = /^[A-Za-z_$][A-Za-z\d_$]*(-[A-Za-z\d_$]+)*$/;

const CAMEL_CASE_REPLACER = [
  [/^[A-Z]/, ($0: string) => $0.toLowerCase()],
  [/(?<=[A-Za-z\d$_-])[_-]([A-Za-z\d$_])/, (_: string, $1: string) => $1.toUpperCase()],
] as const;

const KEBAB_CASE_REPLACER = [
  [/_/g, '-'],
  [/(?<=[A-Za-z\d\$])[A-Z]/g, ($0: string) => `-${$0.toLowerCase()}`],
  [/(?:^)?[A-Z]/g, ($0: string) => $0.toLowerCase()],
] as const;

export function isFunctionExpression(string: string): boolean {
  let mode: FunctionCheckMode = 'START';
  let index = 0;
  let braces = '';

  do {
    const brace = braces.at(-1) ?? '';
    const slice = string.slice(index++);

    switch (mode) {
      case 'START':
        if (FUNCTION_EXPRESSION_FUNCTION_REGEXP.test(slice)) {
          const [match] = slice.match(FUNCTION_EXPRESSION_FUNCTION_REGEXP)!;

          mode = 'FUNCTION';
          index += match.length - 1;
        } else if (FUNCTION_EXPRESSION_SPACE_REGEXP.test(slice)) {
          const [match] = slice.match(FUNCTION_EXPRESSION_SPACE_REGEXP)!;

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
        } else if (mode == 'FUNCTION' && FUNCTION_EXPRESSION_FUNCTION_NAME_REGEXP.test(slice)) {
          const [match] = slice.match(FUNCTION_EXPRESSION_FUNCTION_NAME_REGEXP)!;

          mode = 'FUNCTION_NAME';
          index += match.length - 1;
        } else
          return false;

        break;
      case 'ARROW_ARGS':
      case 'ARROW_BODY':
      case 'FUNCTION_ARGS':
      case 'FUNCTION_SCOPE':
        if (!brace || FUNCTION_EXPRESSION_BRACKET_BRACE_REGEXP.test(brace)) {
          if (FUNCTION_EXPRESSION_ALL_BRACE_REGEXP.test(slice))
            braces += slice[0];
          else if (brace && brace == FUNCTION_EXPRESSION_BRACE_ENDS[slice[0] as keyof typeof FUNCTION_EXPRESSION_BRACE_ENDS]) {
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
        } else if (FUNCTION_EXPRESSION_STRING_BRACE_REGEXP.test(brace)) {
          if (slice.startsWith(brace))
            braces = braces.slice(0, -1);
          else if (FUNCTION_EXPRESSION_ESCAPE_REGEXP.test(slice)) {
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
        if (FUNCTION_EXPRESSION_ARROW_REGEXP.test(slice)) {
          const [match] = slice.match(FUNCTION_EXPRESSION_ARROW_REGEXP)!;

          mode = 'ARROW_BODY';
          index += match.length - 1;
        } else
          return false;

        break;
      case 'FUNCTION_BODY':
        if (slice.startsWith('{')) {
          mode = 'FUNCTION_SCOPE';
          braces += '{';
        } else if (FUNCTION_EXPRESSION_SPACE_REGEXP.test(slice)) {
          const [match] = slice.match(FUNCTION_EXPRESSION_SPACE_REGEXP)!;

          index += match.length - 1;
        } else
          return false;

        break;
      case 'ARROW_END':
      case 'FUNCTION_END':
        if (FUNCTION_EXPRESSION_SPACE_REGEXP.test(slice)) {
          const [match] = slice.match(FUNCTION_EXPRESSION_SPACE_REGEXP)!;

          index += match.length - 1;
        } else
          return false;
    }
  } while (index < string.length);

  return !braces;
}

export function isValidAccessor(string: string): boolean {
  return VALID_ACCESSOR_REGEXP.test(string);
}

export function isValidIdentifier(string: string): boolean {
  return VALID_IDENTIFIER_REGEXP.test(string);
}

export function isValidPropName(string: string): boolean {
  return VALID_PROP_NAME_REGEXP.test(toKebabCase(string));
}

export function stringify(value: any): string {
  if (typeof value == 'string')
    return value;

  try {
    return JSON.stringify(value);
  } catch {
    return String(value);
  }
}

export function toCamelCase(string: string): string {
  return CAMEL_CASE_REPLACER.reduce((string, args) => string.replace(args[0], args[1] as any), string);

}

export function toKebabCase(string: string): string {
  return KEBAB_CASE_REPLACER.reduce((string, args) => string.replace(args[0], args[1] as any), string);
}

// @ts-ignore
window.toCamelCase = toCamelCase;

export function toPascalCase(string: string): string {
  return string
    .replace(/^[a-z]/g, $0 => $0.toUpperCase())
    .replace(/[-_\s]+(.)?/g, (_, $1) => $1.toUpperCase());
}
