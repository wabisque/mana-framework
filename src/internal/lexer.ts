import { LexMode, LexStrategyAction, LexStrategyResult, LexToken } from '#compile';
import { extractCode } from '#internal/code';
import { DIRECTIVE_SHORTHANDS } from '#internal/document';
import { stringToKebabCase, unescapeHTMLEntities } from '#util';

const LEX_REGEXES = {
  comment: [
    /^<!--[\s\S]*?(?:-->|$)/,
    /(^<!--)|(-->$)/g
  ],
  expression: [
    /^\{\{\s*/,
  ],
  parameterAssign: [
    /^\s*(=)\s*/,
  ],
  parameterName: [
    /^\s*([^\s=>]+)/,
    /['"`<]/,
    new RegExp(
      `^(?:m-(?<name>[a-z][a-z\\d]*(?:-[a-z][a-z\\d]*)*)(?::(?<argument>[a-z$][a-z\\d$]*(?:-[a-z$][a-z\\d$]*)*|[A-Za-z_$][A-Za-z\\d_$]*))?)|(?:(?<shorthand>[${RegExp.escape(Object.keys(DIRECTIVE_SHORTHANDS).join(''))
      }])(?<argument>[a-z$][a-z\\d$]*(?:-[a-z$][a-z\\d$]*)*|[A-Za-z_$][A-Za-z\\d_$]*))(?<modifiers>(?:\\.[^.]+)*)?$`
    ),
    new RegExp(`^\\s*(?:m-(?<name>[a-z][a-z\d]*(?:-[a-z][a-z\d]*)*):|(?<shorthand>[${RegExp.escape(Object.keys(DIRECTIVE_SHORTHANDS).join(''))}]))\\[`),
    /^(\.[^.\s=>]*)*/,
  ],
  parameterValue: [
    /^\s*(['"`])/,
    /^\s*([^'"`<]+)/,
  ],
  space: [
    /^\s+/,
  ],
  tag: [
    /^(?:[A-Z][A-Za-z\d]*)+|[a-z][a-z\d]*(?:-[a-z][a-z\d]*)*/,
  ],
  tagCap: [
    /^\s*(\/?>)/,
  ],
  tagTab: [
    /^<\/?/,
  ]
} as const;

const LEX_STRATEGIES: LexStrategyAction[] = [
  lexCommentStrategyAction,
  lexTagTabStrategyAction,
  lexTagStrategyAction,
  lexTagCapStrategyAction,
  lexSpaceStrategyAction,
  lexParameterNameStrategyAction,
  lexParameterAssignStrategyAction,
  lexParameterValueStrategyAction,
  lexExpressionStrategyAction,
  lexTextStrategyAction,
];

function lexCommentStrategyAction(source: string, index: number, mode: LexMode): LexStrategyResult | null {
  if (mode != 'DEFAULT')
    return null;

  const tokens: LexToken[] = [];
  const slice = source.slice(index);
  const match = slice.match(LEX_REGEXES.comment[0]);

  if (!match)
    return null;

  if (!match[0].endsWith('-->'))
    throw new Error('Unexpected end of comment.');

  tokens.push({
    type: 'COMMENT',
    value: match[0].replace(LEX_REGEXES.comment[1], ''),
    source: match[0],
    start: index,
    end: index + match[0].length,
  });

  return { tokens };
}

function lexExpressionStrategyAction(source: string, index: number, mode: LexMode): LexStrategyResult | null {
  if (mode != 'DEFAULT')
    return null;

  const tokens: LexToken[] = [];
  const slice = source.slice(index);
  const terminator = '}}';
  const match = slice.match(LEX_REGEXES.expression[0]);

  if (!match)
    return null;

  const code = extractCode(source, index + match[0].length, terminator);

  if (!code.terminated)
    throw new Error('Unexpected end of expression.');

  tokens.push({
    type: 'EXPRESSION',
    value: code,
    source: match[0] + code.source + terminator,
    start: index,
    end: code.end + terminator.length,
  });

  return { tokens };
}

function lexParameterAssignStrategyAction(source: string, index: number, mode: LexMode): LexStrategyResult | null {
  if (mode != 'PARAMETER_ASSIGNED_EXPRESSION' && mode != 'PARAMETER_ASSIGNED_VALUE')
    return null;

  const tokens: LexToken[] = [];
  const slice = source.slice(index);
  const match = slice.match(LEX_REGEXES.parameterAssign[0]);

  if (!match)
    return null;

  tokens.push({
    type: 'PARAMETER_ASSIGN',
    value: match[1],
    source: match[0],
    start: index,
    end: index + match[0].length,
  });

  return {
    tokens,
    mode: mode == 'PARAMETER_ASSIGNED_EXPRESSION' ? 'PARAMETER_EXPRESSION' : 'PARAMETER_VALUE',
  };
}

function lexParameterNameStrategyAction(source: string, index: number, mode: LexMode): LexStrategyResult | null {
  if (mode != 'PARAMETER' && mode != 'PARAMETER_ASSIGNED_EXPRESSION' && mode != 'PARAMETER_ASSIGNED_VALUE')
    return null;

  const tokens: LexToken[] = [];
  const slice = source.slice(index);
  let match = slice.match(LEX_REGEXES.parameterName[3]);

  if (match) {
    const name = match.groups!.name ?? DIRECTIVE_SHORTHANDS[match.groups!.shorthand];
    const terminator = ']'
    const code = extractCode(source, index + match[0].length, terminator);

    if (code.terminated && code.code) {
      const start = index;
      const modifiers: Record<string, true> = {};
      const [mods = ''] = source.slice(index = code.end + terminator.length).match(LEX_REGEXES.parameterName[4]) ?? [];

      mods.split('.').filter(Boolean).forEach(mod => modifiers[mod] = true);

      tokens.push({
        type: 'PARAMETER_NAME',
        value: {
          name,
          argument: code,
          modifiers,
        },
        source: source.slice(start, index += mods.length),
        start,
        end: index,
      });

      return { tokens, mode: 'PARAMETER_ASSIGNED_EXPRESSION' };
    }
  }

  match = slice.match(LEX_REGEXES.parameterName[0]);

  if (!match)
    return null;

  if (LEX_REGEXES.parameterName[1].test(match[0]))
    throw new Error('Invalid attribute name');

  const token: LexToken = {
    type: 'PARAMETER_NAME',
    value: stringToKebabCase(match[1]),
    source: match[0],
    start: index,
    end: index + match[0].length,
  };

  const directive = match[1].match(LEX_REGEXES.parameterName[2]);

  if (directive) {
    const { name = DIRECTIVE_SHORTHANDS[directive.groups!.shorthand], argument, modifiers: mods } = directive.groups!;
    const modifiers: Record<string, true> = {};

    if (mods)
      mods.split('.').filter(Boolean).forEach(mod => modifiers[mod] = true);

    token.value = {
      name,
      argument: argument ? argument : false,
      modifiers,
    };
  }

  tokens.push(token);

  return {
    tokens,
    mode: directive ? 'PARAMETER_ASSIGNED_EXPRESSION' : 'PARAMETER_ASSIGNED_VALUE',
  }
}

function lexParameterValueStrategyAction(source: string, index: number, mode: LexMode): LexStrategyResult | null {
  if (mode != 'PARAMETER_EXPRESSION' && mode != 'PARAMETER_VALUE')
    return null;

  const tokens: LexToken[] = [];
  const start = index;
  const slice = source.slice(index);

  let match: RegExpMatchArray | null;

  if (match = slice.match(LEX_REGEXES.parameterValue[0])) {
    const marker = match[1];

    index += match[0].length;

    if (mode == 'PARAMETER_EXPRESSION') {
      const code = extractCode(source, index, marker);

      tokens.push({
        type: 'PARAMETER_VALUE',
        value: code,
        source: marker + code.source + marker,
        start,
        end: code.end + marker.length,
      });
    } else {
      let done = false;
      let buffer = '';

      do {
        if (source[index] == marker) {
          done = true;
          index += marker.length;
          break;
        }

        buffer += source[index];
        index++;
      } while (index < source.length);

      if (!done)
        throw new Error('Unexpected end of string.');

      tokens.push({
        type: 'PARAMETER_VALUE',
        value: unescapeHTMLEntities(buffer),
        source: marker + buffer + marker,
        start,
        end: index,
      });
    }
  } else if (match = slice.match(LEX_REGEXES.parameterValue[1])) {
    tokens.push({
      type: 'PARAMETER_VALUE',
      value: mode == 'PARAMETER_EXPRESSION' ? extractCode(match[0], 0) : unescapeHTMLEntities(match[0]),
      source: match[0],
      start,
      end: index + match[0].length,
    });
  } else
    throw new Error('Unexpected parameter value.');

  return {
    tokens,
    mode: 'PARAMETER',
  };
}

function lexSpaceStrategyAction(source: string, index: number, mode: LexMode): LexStrategyResult | null {
  if (mode != 'CLOSING_TAGGED' && mode != 'OPENING_TAGGED' && mode != 'PARAMETER_NAME')
    return null;

  const tokens: LexToken[] = [];
  const slice = source.slice(index);
  const match = slice.match(LEX_REGEXES.space[0]);

  if (!match)
    return null;

  tokens.push({
    type: 'SPACE',
    value: ' ',
    source: match[0],
    start: index,
    end: index + match[0].length,
  });

  return {
    tokens,
    mode: mode == 'OPENING_TAGGED' ? 'PARAMETER' : mode,
  };
}

function lexTagCapStrategyAction(source: string, index: number, mode: LexMode): LexStrategyResult | null {
  if (mode != 'CLOSING_TAGGED' && mode != 'OPENING_TAGGED' && mode != 'PARAMETER' && mode != 'PARAMETER_NAME' && mode != 'PARAMETER_ASSIGNED_EXPRESSION' && mode != 'PARAMETER_ASSIGNED_VALUE')
    return null;

  const tokens: LexToken[] = [];
  const slice = source.slice(index);
  const match = slice.match(LEX_REGEXES.tagCap[0]);

  if (!match)
    return null;

  const slashed = match[1] == '/>';

  if (mode == 'CLOSING_TAGGED' && slashed)
    throw new Error(`Unexpected token '${match[0][0]}'.`);

  tokens.push({
    type: slashed ? 'TAG_CAP_SLASHED' : 'TAG_CAP',
    value: match[1],
    source: match[0],
    start: index,
    end: index + match[0].length,
  });

  return {
    tokens,
    mode: 'DEFAULT',
  };
}

function lexTagStrategyAction(source: string, index: number, mode: LexMode): LexStrategyResult | null {
  if (mode != 'OPENING_TAG' && mode != 'CLOSING_TAG')
    return null;

  const tokens: LexToken[] = [];
  const slice = source.slice(index);
  const match = slice.match(LEX_REGEXES.tag[0]);

  if (!match)
    return null;

  tokens.push({
    type: mode,
    value: stringToKebabCase(match[0]),
    source: match[0],
    start: index,
    end: index + match[0].length,
  });

  return {
    tokens,
    mode: `${mode}GED`,
  };
}

function lexTagTabStrategyAction(source: string, index: number, mode: LexMode): LexStrategyResult | null {
  if (mode != 'DEFAULT')
    return null;

  const tokens: LexToken[] = [];
  const slice = source.slice(index);
  const match = slice.match(LEX_REGEXES.tagTab[0]);

  if (!match)
    return null;

  const slashed: boolean = match[0] == '</';

  tokens.push({
    type: slashed ? 'TAG_TAB_SLASHED' : 'TAG_TAB',
    value: match[0],
    source: match[0],
    start: index,
    end: index + match[0].length,
  });

  return {
    tokens,
    mode: slashed ? 'CLOSING_TAG' : 'OPENING_TAG',
  };
}

function lexTextStrategyAction(source: string, index: number, mode: LexMode): LexStrategyResult | null {
  if (mode != 'DEFAULT')
    return null;

  const tokens: LexToken[] = [];
  const start = index;
  let buffer = '';

  do {
    const peek: LexStrategyResult | null = extractTokens(source, index, mode, [lexTextStrategyAction]);

    if (peek) {
      tokens.push(...peek.tokens);
      mode = peek.mode ?? mode;

      break;
    }

    buffer += source[index] ?? '';
  } while (index++ < source.length);

  if (buffer) {
    tokens.unshift({
      type: 'TEXT',
      value: buffer,
      source: buffer,
      start,
      end: index,
    });
  }

  if (!tokens.length)
    return null;

  return {
    tokens,
    mode,
  };
}

export function extractTokens(source: string, index: number, mode: LexMode, exclude?: LexStrategyAction[]): LexStrategyResult | null {
  for (const action of LEX_STRATEGIES) {
    if (exclude?.includes(action))
      continue;

    const result = action(source, index, mode);

    if (result)
      return result;
  }

  return null;
}
