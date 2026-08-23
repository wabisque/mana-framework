import type { CodeExtract, IterationExtract } from '#rendering';

type CodeExtractionMode = 'ACCESSOR' | 'ACCESSOR_COMMENT' | 'ACCESSOR_INDEX' | 'ACCESSOR_INDEX_COMMENT' | 'ACCESSOR_INDEX_MULTI_COMMENT' | 'ACCESSOR_INDEX_STRING' | 'ACCESSOR_INDEX_TEMPLATE' | 'ACCESSOR_MULTI_COMMENT' | 'ARROW' | 'ARROW_ARGS' | 'ARROW_ARGS_COMMENT' | 'ARROW_ARGS_MULTI_COMMENT' | 'ARROW_ARGS_STRING' | 'ARROW_ARGS_TEMPLATE' | 'ARROW_BODY' | 'ARROW_CONTENT' | 'ARROW_CONTENT_COMMENT' | 'ARROW_CONTENT_INTERPOLATE' | 'ARROW_CONTENT_MULTI_COMMENT' | 'ARROW_CONTENT_STRING' | 'ARROW_CONTENT_TEMPLATE' | 'ARROW_END' | 'ARROW_SCOPE' | 'ARROW_SCOPE_COMMENT' | 'ARROW_SCOPE_INTERPOLATE' | 'ARROW_SCOPE_MULTI_COMMENT' | 'ARROW_SCOPE_STRING' | 'ARROW_SCOPE_TEMPLATE' | 'COMMENT' | 'DEFAULT' | 'FUNCTION_ARGS' | 'FUNCTION_ARGS_COMMENT' | 'FUNCTION_ARGS_MULTI_COMMENT' | 'FUNCTION_ARGS_STRING' | 'FUNCTION_ARGS_TEMPLATE' | 'FUNCTION_BODY' | 'FUNCTION_END' | 'FUNCTION_SCOPE' | 'FUNCTION_SCOPE_COMMENT' | 'FUNCTION_SCOPE_INTERPOLATE' | 'FUNCTION_SCOPE_MULTI_COMMENT' | 'FUNCTION_SCOPE_STRING' | 'FUNCTION_SCOPE_TEMPLATE' | 'GENERAL' | 'MULTI_COMMENT' | 'STRING' | 'TEMPLATE';

const IDENTIFIER_START_CHARSET: string = '$_ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';
const IDENTIFIER_CHARSET: string = IDENTIFIER_START_CHARSET + '0123456789';

const CODE_BRACE_ENDS: Record<string, string> = {
  ')': '(',
  ']': '[',
  '}': '{',
};

export function extractCode(source: string, index: number = 0, terminator?: RegExp): CodeExtract {
  const start = index;

  let mode: CodeExtractionMode = 'DEFAULT';
  let braces = '';
  let rawValue = '';
  let value = '';
  let isAccessor = false;
  let isFunction = false;
  let cap: string | null = null;

  do {
    const slice = source.slice(index);

    if (!braces && terminator) {
      const match = slice.match(terminator);

      if (match) {
        cap = match[0];

        break;
      }
    }

    let match: RegExpMatchArray | null;

    switch (mode) {
      case 'ACCESSOR':
        if (match = slice.match(/^[A-Za-z_$][A-Za-z\d_$]*(?:\s*\.\s*[A-Za-z_$][A-Za-z\d_$]*)*\s*/)) {
          rawValue += match[0];
          value += match[0];
          index += match[0].length;
        } else if (match = slice.match(/^\s*\[\s*/)) {
          mode = 'ACCESSOR_INDEX';
          rawValue += match[0];
          value += match[0];
          index += match[0].length;
        } else if (match = slice.match(/^(\s*)\/\//)) {
          mode = 'ACCESSOR_COMMENT';
          rawValue += match[0];
          value += match[1];
          index += match[0].length;
        } else if (match = slice.match(/^(\s*)\/\*/)) {
          mode = 'ACCESSOR_MULTI_COMMENT';
          rawValue += match[0];
          value += match[1];
          index += match[0].length;
        } else
          mode = 'GENERAL';

        break;
      case 'ACCESSOR_INDEX':
      case 'ARROW_ARGS':
      case 'ARROW_CONTENT':
      case 'ARROW_SCOPE':
      case 'FUNCTION_ARGS':
      case 'FUNCTION_SCOPE':
      case 'GENERAL':
        if (mode == 'GENERAL') {
          isAccessor = false;
          isFunction = false;
        }

        if (match = slice.match(/^[([{]/)) {
          braces += match[0];
          rawValue += match[0];
          value += match[0];
          index += match[0].length;
        } else if (match = slice.match(/^[)\]}]/)) {
          if (braces[0] != CODE_BRACE_ENDS[match[0]])
            throw new Error(`Unexpected char '${match[0]}'.`);

          braces = braces.slice(0, -1);
          rawValue += match[0];
          value += match[0];
          index += match[0].length;

          if (!braces) {
            mode = mode == 'ACCESSOR_INDEX' ? 'ACCESSOR'
              : (mode == 'ARROW_ARGS' ? 'ARROW'
                : (mode == 'ARROW_SCOPE' ? 'ARROW_END'
                  : (mode == 'FUNCTION_ARGS' ? 'FUNCTION_BODY'
                    : (mode == 'FUNCTION_SCOPE' ? 'FUNCTION_END' : mode))));
          } else if (/`$/.test(braces)) {
            mode = mode == 'ACCESSOR_INDEX' ? 'ACCESSOR_INDEX_TEMPLATE'
              : (mode == 'ARROW_ARGS' ? 'ARROW_ARGS_TEMPLATE'
                : (mode == 'ARROW_CONTENT' ? 'ARROW_CONTENT_TEMPLATE'
                  : (mode == 'ARROW_SCOPE' ? 'ARROW_SCOPE_TEMPLATE'
                    : (mode == 'FUNCTION_ARGS' ? 'FUNCTION_ARGS_TEMPLATE'
                      : (mode == 'FUNCTION_SCOPE' ? 'FUNCTION_SCOPE_TEMPLATE' : 'TEMPLATE')))));
          }
        } else if (match = slice.match(/^['"`]/)) {
          if (match[0] == '`') {
            mode = mode == 'ACCESSOR_INDEX' ? 'ACCESSOR_INDEX_TEMPLATE'
              : (mode == 'ARROW_ARGS' ? 'ARROW_ARGS_TEMPLATE'
                : (mode == 'ARROW_CONTENT' ? 'ARROW_CONTENT_TEMPLATE'
                  : (mode == 'ARROW_SCOPE' ? 'ARROW_SCOPE_TEMPLATE'
                    : (mode == 'FUNCTION_ARGS' ? 'FUNCTION_ARGS_TEMPLATE'
                      : (mode == 'FUNCTION_SCOPE' ? 'FUNCTION_SCOPE_TEMPLATE' : 'TEMPLATE')))));
          } else {
            mode = mode == 'ACCESSOR_INDEX' ? 'ACCESSOR_INDEX_STRING'
              : (mode == 'ARROW_ARGS' ? 'ARROW_ARGS_STRING'
                : (mode == 'ARROW_CONTENT' ? 'ARROW_CONTENT_STRING'
                  : (mode == 'ARROW_SCOPE' ? 'ARROW_SCOPE_STRING'
                    : (mode == 'FUNCTION_ARGS' ? 'FUNCTION_ARGS_STRING'
                      : (mode == 'FUNCTION_SCOPE' ? 'FUNCTION_SCOPE_STRING' : 'STRING')))));
          }

          braces += match[0];
          rawValue += match[0];
          value += match[0];
          index += match[0].length;
        } else if (match = slice.match(/^\/\//)) {
          mode = mode == 'ACCESSOR_INDEX' ? 'ACCESSOR_INDEX_COMMENT'
            : (mode == 'ARROW_ARGS' ? 'ARROW_ARGS_COMMENT'
              : (mode == 'ARROW_CONTENT' ? 'ARROW_CONTENT_COMMENT'
                : (mode == 'ARROW_SCOPE' ? 'ARROW_SCOPE_COMMENT'
                  : (mode == 'FUNCTION_ARGS' ? 'FUNCTION_ARGS_COMMENT'
                    : (mode == 'FUNCTION_SCOPE' ? 'FUNCTION_SCOPE_COMMENT' : 'COMMENT')))));
          rawValue += match[0];
          index += match[0].length;
        } else if (match = slice.match(/^\/\*/)) {
          mode = mode == 'ACCESSOR_INDEX' ? 'ACCESSOR_INDEX_MULTI_COMMENT'
            : (mode == 'ARROW_ARGS' ? 'ARROW_ARGS_MULTI_COMMENT'
              : (mode == 'ARROW_CONTENT' ? 'ARROW_CONTENT_MULTI_COMMENT'
                : (mode == 'ARROW_SCOPE' ? 'ARROW_SCOPE_MULTI_COMMENT'
                  : (mode == 'FUNCTION_ARGS' ? 'FUNCTION_ARGS_MULTI_COMMENT'
                    : (mode == 'FUNCTION_SCOPE' ? 'FUNCTION_SCOPE_MULTI_COMMENT' : 'MULTI_COMMENT')))));
          rawValue += match[0];
          index += match[0].length;
        } else {
          if (!braces && mode == 'ARROW_CONTENT' && slice[0] == ';') {
            isFunction = false;
            mode = 'GENERAL';
          }

          rawValue += slice[0];
          value += slice[0];
          index++;
        }

        break;
      case 'ACCESSOR_COMMENT':
      case 'ACCESSOR_INDEX_COMMENT':
      case 'ARROW_ARGS_COMMENT':
      case 'ARROW_CONTENT_COMMENT':
      case 'ARROW_SCOPE_COMMENT':
      case 'COMMENT':
      case 'FUNCTION_ARGS_COMMENT':
      case 'FUNCTION_SCOPE_COMMENT':
        if (match = slice.match(/^.*([\r\n]*)/)) {
          mode = mode == 'ACCESSOR_COMMENT' ? 'ACCESSOR'
            : (mode == 'ACCESSOR_INDEX_COMMENT' ? 'ACCESSOR_INDEX'
              : (mode == 'ARROW_ARGS_COMMENT' ? 'ARROW_ARGS'
                : (mode == 'ARROW_CONTENT_COMMENT' ? 'ARROW_CONTENT'
                  : (mode == 'ARROW_SCOPE_COMMENT' ? 'ARROW_SCOPE'
                    : (mode == 'FUNCTION_ARGS_COMMENT' ? 'FUNCTION_ARGS'
                      : (mode == 'FUNCTION_SCOPE_COMMENT' ? 'FUNCTION_SCOPE' : 'GENERAL'))))));
          rawValue += match[0];
          value += match[1];
          index += match[0].length;
        } else
          throw new Error('Invalid comment.');

        break;
      case 'ACCESSOR_INDEX_MULTI_COMMENT':
      case 'ACCESSOR_MULTI_COMMENT':
      case 'ARROW_ARGS_MULTI_COMMENT':
      case 'ARROW_CONTENT_MULTI_COMMENT':
      case 'ARROW_SCOPE_MULTI_COMMENT':
      case 'FUNCTION_ARGS_MULTI_COMMENT':
      case 'FUNCTION_SCOPE_MULTI_COMMENT':
      case 'MULTI_COMMENT':
        if (match = slice.match(/^.*\*\//)) {
          mode = mode == 'ACCESSOR_MULTI_COMMENT' ? 'ACCESSOR'
            : (mode == 'ACCESSOR_INDEX_MULTI_COMMENT' ? 'ACCESSOR_INDEX'
              : (mode == 'ARROW_ARGS_MULTI_COMMENT' ? 'ARROW_ARGS'
                : (mode == 'ARROW_CONTENT_MULTI_COMMENT' ? 'ARROW_CONTENT'
                  : (mode == 'ARROW_SCOPE_MULTI_COMMENT' ? 'ARROW_SCOPE'
                    : (mode == 'FUNCTION_ARGS_MULTI_COMMENT' ? 'FUNCTION_ARGS'
                      : (mode == 'FUNCTION_SCOPE_MULTI_COMMENT' ? 'FUNCTION_SCOPE' : 'GENERAL'))))));
          rawValue += match[0];
          index += match[0].length;
        } else
          throw new Error('Invalid multiline comment.');

        break;
      case 'ACCESSOR_INDEX_STRING':
      case 'ACCESSOR_INDEX_TEMPLATE':
      case 'ARROW_ARGS_STRING':
      case 'ARROW_ARGS_TEMPLATE':
      case 'ARROW_CONTENT_STRING':
      case 'ARROW_CONTENT_TEMPLATE':
      case 'ARROW_SCOPE_STRING':
      case 'ARROW_SCOPE_TEMPLATE':
      case 'FUNCTION_ARGS_STRING':
      case 'FUNCTION_ARGS_TEMPLATE':
      case 'FUNCTION_SCOPE_STRING':
      case 'FUNCTION_SCOPE_TEMPLATE':
      case 'STRING':
      case 'TEMPLATE':
        if (match = slice.match(/^['"`]/)) {
          if (match[0] == braces.at(-1)) {
            braces = braces.slice(0, -1);

            mode = mode == 'ACCESSOR_INDEX_STRING' || mode == 'ACCESSOR_INDEX_TEMPLATE' ? 'ACCESSOR_INDEX'
              : (mode == 'ARROW_ARGS_STRING' || mode == 'ARROW_ARGS_TEMPLATE' ? 'ARROW_ARGS'
                : (mode == 'ARROW_CONTENT_STRING' || mode == 'ARROW_CONTENT_TEMPLATE' ? 'ARROW_CONTENT'
                  : (mode == 'ARROW_SCOPE_STRING' || mode == 'ARROW_SCOPE_TEMPLATE' ? 'ARROW_SCOPE'
                    : (mode == 'FUNCTION_ARGS_STRING' || mode == 'FUNCTION_ARGS_TEMPLATE' ? 'FUNCTION_ARGS'
                      : (mode == 'FUNCTION_SCOPE_STRING' || mode == 'FUNCTION_SCOPE_TEMPLATE' ? 'FUNCTION_SCOPE' : 'GENERAL')))));
          }

          rawValue += match[0];
          value += match[0];
          index += match[0].length;
        } else if (match = slice.match(/^\\(.)/)) {
          rawValue += match[0];
          value += match[0];
          index += match[0].length;
        } else if (match = slice.match(/^.*(?<!\\)\$(\{)/)) {
          if (/`$/.test(braces)) {
            mode = mode == 'ACCESSOR_INDEX_TEMPLATE' ? 'ACCESSOR_INDEX'
              : (mode == 'ARROW_ARGS_TEMPLATE' ? 'ARROW_ARGS'
                : (mode == 'FUNCTION_ARGS_TEMPLATE' ? 'FUNCTION_ARGS'
                  : (mode == 'TEMPLATE' ? 'GENERAL' : mode)));
            braces += match[1];
          }

          rawValue += match[0];
          value += match[0];
          index += match[0].length;
        } else {
          rawValue += slice[0];
          value += slice[0];
          index++;
        }

        break;
      case 'ARROW':
        if (match = slice.match(/^\s*=>\s*/)) {
          isFunction = true;
          mode = 'ARROW_BODY';
          rawValue += match[0];
          value += match[0];
          index += match[0].length;
        } else
          mode = 'GENERAL';

        break;
      case 'ARROW_BODY':
      case 'FUNCTION_BODY':
        if (match = slice.match(/^\s*(\{)/)) {
          mode = mode == 'ARROW_BODY' ? 'ARROW_SCOPE' : 'FUNCTION_SCOPE';
          braces += match[1];
          rawValue += match[0];
          value += match[0];
          index += match[0].length;
        } else if (match = slice.match(/^\s*(?=[^\s])?/)) {
          if (mode == 'ARROW_BODY') {
            mode = 'ARROW_CONTENT';
            rawValue += match[0];
            value += match[0];
            index += match[0].length;
          } else
            mode = 'GENERAL';
        } else {
          rawValue += slice[0];
          value += slice[0];
          index++;
        }

        break;
      case 'DEFAULT':
        if (match = slice.match(/^function(?:\s+[A-Za-z_$][A-Za-z\d_$]*)?\s*\(/)) {
          isFunction = true;
          braces += '(';
          mode = 'FUNCTION_ARGS';
          rawValue += match[0];
          value += match[0];
          index += match[0].length;
        } else if (match = slice.match(/^[A-Za-z_$][A-Za-z\d_$]*\s*=>\s*/)) {
          isFunction = true;
          mode = 'ARROW_BODY';
          rawValue += match[0];
          value += match[0];
          index += match[0].length;
        } else if (match = slice.match(/^[A-Za-z_$][A-Za-z\d_$]*(?:\s*\.\s*[A-Za-z_$][A-Za-z\d_$]*)*\s*/)) {
          isAccessor = true;
          mode = 'ACCESSOR';
          rawValue += match[0];
          value += match[0];
          index += match[0].length;
        } else if (match = slice.match(/^\s+/)) {
          rawValue += match[0];
          value += match[0];
          index += match[0].length;
        } else if (match = slice.match(/^\(/)) {
          mode = 'ARROW_ARGS';
          braces += match[0];
          rawValue += match[0];
          value += match[0];
          index += match[0].length;
        } else
          mode = 'GENERAL';

        break;
      case 'ARROW_END':
      case 'FUNCTION_END':
        if (match = slice.match(/^[\s]/)) {
          rawValue += match[0];
          value += match[0];
          index += match[0].length;
        } else
          mode = 'GENERAL';
    }
  } while (index < source.length);

  rawValue = rawValue.trim();
  value = value.trim();

  return {
    rawValue,
    value,
    cap,
    isAccessor,
    isFunction,
    source: source.slice(start, index),
    start,
    end: index,
  };
}

export function extractIteration(code: CodeExtract): IterationExtract | null {
  const iterator = extractCode(code.value, 0, /^in|of(?=[^A-Za-z\d_$])/);
  const iterable = extractCode(code.value, iterator.end + (iterator.cap?.length ?? 0));

  if (!iterator.value || !iterable.value)
    return null;

  return {
    iterator,
    iterable,
    source: code,
  };
}

export function generateRandomIdentifier(length: number = 16): string {
  let result = '';

  while (result.length < length) {
    const charset = result.length ? IDENTIFIER_CHARSET : IDENTIFIER_START_CHARSET;
    const index = Math.floor(Math.random() * charset.length);

    result += charset[index];
  }

  return result;
}
