import { CodeResult } from '#compile';

type CodeMode = 'ACCESSOR' | 'ACCESSOR_COMMENT' | 'ACCESSOR_INDEX' | 'ACCESSOR_INDEX_COMMENT' | 'ACCESSOR_INDEX_MULTI_COMMENT' | 'ACCESSOR_INDEX_STRING' | 'ACCESSOR_INDEX_TEMPLATE' | 'ACCESSOR_MULTI_COMMENT' | 'ARROW' | 'ARROW_ARGS' | 'ARROW_ARGS_COMMENT' | 'ARROW_ARGS_MULTI_COMMENT' | 'ARROW_ARGS_STRING' | 'ARROW_ARGS_TEMPLATE' | 'ARROW_BODY' | 'ARROW_CONTENT' | 'ARROW_CONTENT_COMMENT' | 'ARROW_CONTENT_INTERPOLATE' | 'ARROW_CONTENT_MULTI_COMMENT' | 'ARROW_CONTENT_STRING' | 'ARROW_CONTENT_TEMPLATE' | 'ARROW_END' | 'ARROW_SCOPE' | 'ARROW_SCOPE_COMMENT' | 'ARROW_SCOPE_INTERPOLATE' | 'ARROW_SCOPE_MULTI_COMMENT' | 'ARROW_SCOPE_STRING' | 'ARROW_SCOPE_TEMPLATE' | 'COMMENT' | 'DEFAULT' | 'FUNCTION_ARGS' | 'FUNCTION_ARGS_COMMENT' | 'FUNCTION_ARGS_MULTI_COMMENT' | 'FUNCTION_ARGS_STRING' | 'FUNCTION_ARGS_TEMPLATE' | 'FUNCTION_BODY' | 'FUNCTION_END' | 'FUNCTION_SCOPE' | 'FUNCTION_SCOPE_COMMENT' | 'FUNCTION_SCOPE_INTERPOLATE' | 'FUNCTION_SCOPE_MULTI_COMMENT' | 'FUNCTION_SCOPE_STRING' | 'FUNCTION_SCOPE_TEMPLATE' | 'GENERAL' | 'MULTI_COMMENT' | 'STRING' | 'TEMPLATE';

const CODE_BRACE_ENDS: Record<string, string> = {
  ')': '(',
  ']': '[',
  '}': '{',
};

const CODE_REGEXES = [
  /^[A-Za-z_$][A-Za-z\d_$]*(?:\s*\.\s*[A-Za-z_$][A-Za-z\d_$]*)*\s*/,
  /^\s*\[\s*/,
  /^\s*\/\//,
  /^\s*\/\*/,
  /^[([{]/,
  /^[)\]}]/,
  /`$/,
  /^['"`]/,
  /^\/\//,
  /^\/\*/,
  /^.*[\r\n]*/,
  /^.*\*\//,
  /^\\(.)/,
  /^.*(?<!\\)\$(\{)/,
  /^\s*=>\s*/,
  /^\s*(\{)/,
  /^\s*(?=[^\s])?/,
  /^function(?:\s+[A-Za-z_$][A-Za-z\d_$]*)?\s*\(/,
  /^[A-Za-z_$][A-Za-z\d_$]*\s*=>\s*/,
  /^\s+/,
  /^\(/,
  /^[\s]/,
] as const;

export function extractCode(source: string, index: number, terminator?: string): CodeResult {
  const start = index;

  let mode: CodeMode = 'DEFAULT';
  let braces = '';
  let code = '';
  let accessor = false;
  let func = false;
  let terminated = false;

  do {
    const slice = source.slice(index);

    if (!braces && terminator && slice.startsWith(terminator)) {
      terminated = true;
      break;
    }

    let match: RegExpMatchArray | null;

    switch (mode) {
      case 'ACCESSOR':
        if (match = slice.match(CODE_REGEXES[0])) {
          code += match[0];
          index += match[0].length;
        } else if (match = slice.match(CODE_REGEXES[1])) {
          mode = 'ACCESSOR_INDEX';
          code += match[0];
          index += match[0].length;
        } else if (match = slice.match(CODE_REGEXES[2])) {
          mode = 'ACCESSOR_COMMENT';
          code += match[0];
          index += match[0].length;
        } else if (match = slice.match(CODE_REGEXES[3])) {
          mode = 'ACCESSOR_MULTI_COMMENT';
          code += match[0];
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
          accessor = false;
          func = false;
        }

        if (match = slice.match(CODE_REGEXES[4])) {
          braces += match[0];
          code += match[0];
          index += match[0].length;
        } else if (match = slice.match(CODE_REGEXES[5])) {
          if (braces[0] != CODE_BRACE_ENDS[match[0]])
            throw new Error(`Unexpected char '${match[0]}'.`);

          braces = braces.slice(0, -1);
          code += match[0];
          index += match[0].length;

          if (!braces) {
            mode = mode == 'ACCESSOR_INDEX' ? 'ACCESSOR'
              : (mode == 'ARROW_ARGS' ? 'ARROW'
                : (mode == 'ARROW_SCOPE' ? 'ARROW_END'
                  : (mode == 'FUNCTION_ARGS' ? 'FUNCTION_BODY'
                    : (mode == 'FUNCTION_SCOPE' ? 'FUNCTION_END' : mode))));
          } else if (CODE_REGEXES[6].test(braces)) {
            mode = mode == 'ACCESSOR_INDEX' ? 'ACCESSOR_INDEX_TEMPLATE'
              : (mode == 'ARROW_ARGS' ? 'ARROW_ARGS_TEMPLATE'
                : (mode == 'ARROW_CONTENT' ? 'ARROW_CONTENT_TEMPLATE'
                  : (mode == 'ARROW_SCOPE' ? 'ARROW_SCOPE_TEMPLATE'
                    : (mode == 'FUNCTION_ARGS' ? 'FUNCTION_ARGS_TEMPLATE'
                      : (mode == 'FUNCTION_SCOPE' ? 'FUNCTION_SCOPE_TEMPLATE' : 'TEMPLATE')))));
          }
        } else if (match = slice.match(CODE_REGEXES[7])) {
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
          code += match[0];
          index += match[0].length;
        } else if (match = slice.match(CODE_REGEXES[8])) {
          mode = mode == 'ACCESSOR_INDEX' ? 'ACCESSOR_INDEX_COMMENT'
            : (mode == 'ARROW_ARGS' ? 'ARROW_ARGS_COMMENT'
              : (mode == 'ARROW_CONTENT' ? 'ARROW_CONTENT_COMMENT'
                : (mode == 'ARROW_SCOPE' ? 'ARROW_SCOPE_COMMENT'
                  : (mode == 'FUNCTION_ARGS' ? 'FUNCTION_ARGS_COMMENT'
                    : (mode == 'FUNCTION_SCOPE' ? 'FUNCTION_SCOPE_COMMENT' : 'COMMENT')))));
          code += match[0];
          index += match[0].length;
        } else if (match = slice.match(CODE_REGEXES[9])) {
          mode = mode == 'ACCESSOR_INDEX' ? 'ACCESSOR_INDEX_MULTI_COMMENT'
            : (mode == 'ARROW_ARGS' ? 'ARROW_ARGS_MULTI_COMMENT'
              : (mode == 'ARROW_CONTENT' ? 'ARROW_CONTENT_MULTI_COMMENT'
                : (mode == 'ARROW_SCOPE' ? 'ARROW_SCOPE_MULTI_COMMENT'
                  : (mode == 'FUNCTION_ARGS' ? 'FUNCTION_ARGS_MULTI_COMMENT'
                    : (mode == 'FUNCTION_SCOPE' ? 'FUNCTION_SCOPE_MULTI_COMMENT' : 'MULTI_COMMENT')))));
          code += match[0];
          index += match[0].length;
        } else {
          if (!braces && mode == 'ARROW_CONTENT' && slice[0] == ';')
            mode = 'GENERAL';

          code += slice[0];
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
        if (match = slice.match(CODE_REGEXES[10])) {
          mode = mode == 'ACCESSOR_COMMENT' ? 'ACCESSOR'
            : (mode == 'ACCESSOR_INDEX_COMMENT' ? 'ACCESSOR_INDEX'
              : (mode == 'ARROW_ARGS_COMMENT' ? 'ARROW_ARGS'
                : (mode == 'ARROW_CONTENT_COMMENT' ? 'ARROW_CONTENT'
                  : (mode == 'ARROW_SCOPE_COMMENT' ? 'ARROW_SCOPE'
                    : (mode == 'FUNCTION_ARGS_COMMENT' ? 'FUNCTION_ARGS'
                      : (mode == 'FUNCTION_SCOPE_COMMENT' ? 'FUNCTION_SCOPE' : 'GENERAL'))))));
          code += match[0];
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
        if (match = slice.match(CODE_REGEXES[11])) {
          mode = mode == 'ACCESSOR_MULTI_COMMENT' ? 'ACCESSOR'
            : (mode == 'ACCESSOR_INDEX_MULTI_COMMENT' ? 'ACCESSOR_INDEX'
              : (mode == 'ARROW_ARGS_MULTI_COMMENT' ? 'ARROW_ARGS'
                : (mode == 'ARROW_CONTENT_MULTI_COMMENT' ? 'ARROW_CONTENT'
                  : (mode == 'ARROW_SCOPE_MULTI_COMMENT' ? 'ARROW_SCOPE'
                    : (mode == 'FUNCTION_ARGS_MULTI_COMMENT' ? 'FUNCTION_ARGS'
                      : (mode == 'FUNCTION_SCOPE_MULTI_COMMENT' ? 'FUNCTION_SCOPE' : 'GENERAL'))))));
          code += match[0];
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
        if (match = slice.match(CODE_REGEXES[7])) {
          if (match[0] == braces.at(-1)) {
            braces = braces.slice(0, -1);

            mode = mode == 'ACCESSOR_INDEX_STRING' || mode == 'ACCESSOR_INDEX_TEMPLATE' ? 'ACCESSOR_INDEX'
              : (mode == 'ARROW_ARGS_STRING' || mode == 'ARROW_ARGS_TEMPLATE' ? 'ARROW_ARGS'
                : (mode == 'ARROW_CONTENT_STRING' || mode == 'ARROW_CONTENT_TEMPLATE' ? 'ARROW_CONTENT'
                  : (mode == 'ARROW_SCOPE_STRING' || mode == 'ARROW_SCOPE_TEMPLATE' ? 'ARROW_SCOPE'
                    : (mode == 'FUNCTION_ARGS_STRING' || mode == 'FUNCTION_ARGS_TEMPLATE' ? 'FUNCTION_ARGS'
                      : (mode == 'FUNCTION_SCOPE_STRING' || mode == 'FUNCTION_SCOPE_TEMPLATE' ? 'FUNCTION_SCOPE' : 'GENERAL')))));
          }

          code += match[0];
          index += match[0].length;
        } else if (match = slice.match(CODE_REGEXES[12])) {
          code += match[0];
          index += match[0].length;
        } else if (match = slice.match(CODE_REGEXES[13])) {
          if (CODE_REGEXES[6].test(braces)) {
            mode = mode == 'ACCESSOR_INDEX_TEMPLATE' ? 'ACCESSOR_INDEX'
              : (mode == 'ARROW_ARGS_TEMPLATE' ? 'ARROW_ARGS'
                : (mode == 'FUNCTION_ARGS_TEMPLATE' ? 'FUNCTION_ARGS'
                  : (mode == 'TEMPLATE' ? 'GENERAL' : mode)));
            braces += match[1];
          }

          code += match[0];
          index += match[0].length;
        } else {
          code += slice[0];
          index++;
        }

        break;
      case 'ARROW':
        if (match = slice.match(CODE_REGEXES[14])) {
          mode = 'ARROW_BODY';
          code += match[0];
          index += match[0].length;
        } else
          mode = 'GENERAL';

        break;
      case 'ARROW_BODY':
      case 'FUNCTION_BODY':
        if (match = slice.match(CODE_REGEXES[15])) {
          mode = mode == 'ARROW_BODY' ? 'ARROW_SCOPE' : 'FUNCTION_SCOPE';
          braces += match[1];
          code += match[0];
          index += match[0].length;
        } else if (match = slice.match(CODE_REGEXES[16])) {
          if (mode == 'ARROW_BODY') {
            mode = 'ARROW_CONTENT';
            code += match[0];
            index += match[0].length;
          } else
            mode = 'GENERAL';
        } else {
          code += slice[0];
          index++;
        }

        break;
      case 'DEFAULT':
        if (match = slice.match(CODE_REGEXES[17])) {
          code += match[0];
          func = true;
          mode = 'FUNCTION_ARGS';
          braces += '(';
          index += match[0].length;
        } else if (match = slice.match(CODE_REGEXES[18])) {
          func = true;
          mode = 'ARROW_BODY';
          code += match[0];
          index += match[0].length;
        } else if (match = slice.match(CODE_REGEXES[0])) {
          accessor = true;
          mode = 'ACCESSOR';
          code += match[0];
          index += match[0].length;
        } else if (match = slice.match(CODE_REGEXES[19])) {
          code += match[0];
          index += match[0].length;
        } else if (match = slice.match(CODE_REGEXES[20])) {
          func = true;
          mode = 'ARROW_ARGS';
          braces += match[0];
          code += match[0];
          index += match[0].length;
        } else
          mode = 'GENERAL';

        break;
      case 'ARROW_END':
      case 'FUNCTION_END':
        if (match = slice.match(CODE_REGEXES[21])) {
          code += match[0];
          index += match[0].length;
        } else
          mode = 'GENERAL';
    }
  } while (index < source.length);

  return {
    code: code.trim(),
    accessor,
    func,
    terminated,
    source: source.slice(start, index),
    start,
    end: index,
  };
}
