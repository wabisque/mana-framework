import {
  CodeResult,
  LexMode,
  LexStrategyAction,
  LexStrategyResult,
  LexToken,
  ParseCommentNode,
  ParseDocumentNode,
  ParseExpressionNode,
  ParseNode,
  ParseParameter,
  ParseStrategyAction,
  ParseTextNode
} from '#compile';
import {
  Comment,
  Component,
  ComponentDefinition,
  Element,
  type Entity,
  EntityOptions,
  type Environment,
  Expression,
  Text
} from '#core';
import { stringToKebabCase } from '#util';

type CodeMode = 'ACCESSOR' | 'ACCESSOR_COMMENT' | 'ACCESSOR_INDEX' | 'ACCESSOR_INDEX_COMMENT' | 'ACCESSOR_INDEX_MULTI_COMMENT' | 'ACCESSOR_INDEX_STRING' | 'ACCESSOR_INDEX_TEMPLATE' | 'ACCESSOR_MULTI_COMMENT' | 'ARROW' | 'ARROW_ARGS' | 'ARROW_ARGS_COMMENT' | 'ARROW_ARGS_MULTI_COMMENT' | 'ARROW_ARGS_STRING' | 'ARROW_ARGS_TEMPLATE' | 'ARROW_BODY' | 'ARROW_CONTENT' | 'ARROW_CONTENT_COMMENT' | 'ARROW_CONTENT_INTERPOLATE' | 'ARROW_CONTENT_MULTI_COMMENT' | 'ARROW_CONTENT_STRING' | 'ARROW_CONTENT_TEMPLATE' | 'ARROW_END' | 'ARROW_SCOPE' | 'ARROW_SCOPE_COMMENT' | 'ARROW_SCOPE_INTERPOLATE' | 'ARROW_SCOPE_MULTI_COMMENT' | 'ARROW_SCOPE_STRING' | 'ARROW_SCOPE_TEMPLATE' | 'COMMENT' | 'DEFAULT' | 'FUNCTION_ARGS' | 'FUNCTION_ARGS_COMMENT' | 'FUNCTION_ARGS_MULTI_COMMENT' | 'FUNCTION_ARGS_STRING' | 'FUNCTION_ARGS_TEMPLATE' | 'FUNCTION_BODY' | 'FUNCTION_END' | 'FUNCTION_SCOPE' | 'FUNCTION_SCOPE_COMMENT' | 'FUNCTION_SCOPE_INTERPOLATE' | 'FUNCTION_SCOPE_MULTI_COMMENT' | 'FUNCTION_SCOPE_STRING' | 'FUNCTION_SCOPE_TEMPLATE' | 'GENERAL' | 'MULTI_COMMENT' | 'STRING' | 'TEMPLATE';

type DocumentParseMode = 'CONTENT' | 'END_TAG' | 'START_TAG' | 'PARAMETER';

type ElementConfiguration = {
  closed?: boolean;
  input?: boolean;
};

const _CODE_BRACE_ENDS: Record<string, string> = {
  ')': '(',
  ']': '[',
  '}': '{',
};

const _DIRECTIVE_SYMBOLS: Record<string, string> = {
  ':': 'bind',
  '@': 'on',
  '#': 'slot',
};

const _ELEMENT_OPTIONS: Record<string, ElementConfiguration> = {
  input: {
    closed: true,
    input: true,
  }
};

const _LEX_STRATEGIES: LexStrategyAction[] = [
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

const _PARSE_STRATEGIES: ParseStrategyAction[] = [
  parseDocumentStrategyAction,
  parseCommentStrategyAction,
  parseExpressionStrategyAction,
  parseTextStrategyAction,
];

function lexCommentStrategyAction(source: string, index: number, mode: LexMode): LexStrategyResult | null {
  if (mode != 'DEFAULT')
    return null;

  const tokens: LexToken[] = [];
  const slice: string = source.slice(index);
  const match: RegExpMatchArray | null = slice.match(/^<!--[\s\S]*?(?:-->|$)/);

  if (!match)
    return null;

  if (!match[0].endsWith('-->'))
    throw new Error('Unexpected end of comment.');

  tokens.push({
    type: 'COMMENT',
    value: match[0].replace(/(^<!--)|(-->$)/g, ''),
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
  const slice: string = source.slice(index);
  const terminator: string = '}}';
  const match: RegExpMatchArray | null = slice.match(/^\{\{\s*/);

  if (!match)
    return null;

  const code: CodeResult = extractCode(source, index + match[0].length, terminator);

  if (!code.terminated)
    throw new Error('Unexpected end of expression.');

  tokens.push({
    type: 'EXPRESSION',
    value: code.code,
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
  const slice: string = source.slice(index);
  const match: RegExpMatchArray | null = slice.match(/^\s*=\s*/);

  if (!match)
    return null;

  tokens.push({
    type: 'PARAMETER_ASSIGN',
    value: '=',
    source: match[0],
    start: index,
    end: index + match[0].length,
  });

  return {
    tokens,
    mode: mode == 'PARAMETER_ASSIGNED_EXPRESSION' ? 'PARAMETER_EXPRESSION' : 'PARAMETER_VALUE',
  }
}

function lexParameterNameStrategyAction(source: string, index: number, mode: LexMode): LexStrategyResult | null {
  if (mode != 'PARAMETER' && mode != 'PARAMETER_ASSIGNED_EXPRESSION' && mode != 'PARAMETER_ASSIGNED_VALUE')
    return null;

  const tokens: LexToken[] = [];
  const slice: string = source.slice(index);
  const match: RegExpMatchArray | null = slice.match(/^\s*([^\s=>]+)/);

  if (!match)
    return null;

  if (/['"`<]/.test(match[0]))
    throw new Error('Invalid attribute name');

  const token: LexToken = {
    type: 'PARAMETER_NAME',
    value: match[1].trim(),
    source: match[0],
    start: index,
    end: index + match[0].length,
  };

  const regexp: RegExp = new RegExp(`^(?:m-(?<name>[a-z][a-z\d]*(?:-[a-z][a-z\d]*)*)(?::(?<argument>[a-z$][a-z\d$]*(?:-[a-z$][a-z\d$]*)*|[A-Za-z_$][A-Za-z\d_$]*))?)|(?:(?<symbol>[${RegExp.escape(Object.keys(_DIRECTIVE_SYMBOLS).join(''))
    }])(?<argument>[a-z$][a-z\d$]*(?:-[a-z$][a-z\d$]*)*|[A-Za-z_$][A-Za-z\d_$]*))(?<modifiers>(?:\.[^.]+)*)?$`);
  const directive: RegExpMatchArray | null = match[1].match(regexp);

  if (directive) {
    const { name = _DIRECTIVE_SYMBOLS[directive.groups!.symbol], argument = null, modifiers: mods = null } = directive.groups!;
    const modifiers: Record<string, true> = {};

    if (mods)
      mods.split('.').filter(Boolean).forEach(mod => modifiers[mod] = true);

    token.directive = {
      name,
      argument,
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
  const start: number = index;
  const slice: string = source.slice(index);

  let match: RegExpMatchArray | null;

  if (match = slice.match(/^\s*(['"`])/)) {
    const marker = match[1];

    index += match[0].length;

    if (mode == 'PARAMETER_EXPRESSION') {
      const code: CodeResult = extractCode(source, index, marker);

      tokens.push({
        type: 'PARAMETER_VALUE',
        value: code.code,
        source: marker + code.source + marker,
        start,
        end: code.end + marker.length,
        code: {
          accessor: code.accessor,
          func: code.func,
        }
      });
    } else {
      let done: boolean = false;
      let buffer: string = '';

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
        value: buffer,
        source: marker + buffer + marker,
        start,
        end: index,
      });
    }
  } else if (match = slice.match(/^\s*([^'"`<]+)/)) {
    const token: LexToken = {
      type: 'PARAMETER_VALUE',
      value: match[0].trim(),
      source: match[0],
      start,
      end: index + match[0].length,
    };

    if (mode == 'PARAMETER_EXPRESSION') {
      const code: CodeResult = extractCode(match[0], 0);

      token.code = {
        accessor: code.accessor,
        func: code.func,
      };
    }

    tokens.push(token);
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
  const slice: string = source.slice(index);
  const match: RegExpMatchArray | null = slice.match(/^\s+/);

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
  const slice: string = source.slice(index);
  const match: RegExpMatchArray | null = slice.match(/^\/?>/);

  if (!match)
    return null;

  const slashed: boolean = match[0] == '/>';

  if (mode == 'CLOSING_TAGGED' && slashed)
    throw new Error(`Unexpected token '${match[0][0]}'.`);

  tokens.push({
    type: match[0] == '/>' ? 'TAG_CAP_SLASHED' : 'TAG_CAP',
    value: match[0],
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
  const slice: string = source.slice(index);
  const match: RegExpMatchArray | null = slice.match(/^(?:[A-Z][A-Za-z\d]*)+|[a-z][a-z\d]*(?:-[a-z][a-z\d]*)*/);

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
  const slice: string = source.slice(index);
  const match: RegExpMatchArray | null = slice.match(/^<\/?/);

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

  const start: number = index;
  let buffer: string = '';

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

function parseCommentStrategyAction(source: LexToken[], index: number): ParseCommentNode | null {
  const token: LexToken = source[index];

  if (token?.type != 'COMMENT')
    return null;

  return {
    type: 'COMMENT',
    content: token.value,
    source: [token],
    start: index,
    end: index + 1,
  };
}

function parseDocumentStrategyAction(source: LexToken[], index: number, environment: Environment): ParseDocumentNode | null {
  if (source[index]?.type != 'TAG_TAB')
    return null;

  const start: number = index;
  const tagToken: LexToken = source[index + 1];

  if (tagToken.type != 'OPENING_TAG')
    throw new Error(`Expected opening tag, found <${tagToken.type}>.`);

  const definition: ComponentDefinition | null = environment.resolveComponent(tagToken.value);
  const children: ParseNode[] = [];
  const parameters: ParseParameter[] = [];
  let parameter: LexToken | null = null;
  let mode: DocumentParseMode = 'START_TAG';
  let closed: boolean = false;

  index += 2;

  loop: do {
    switch (mode) {
      case 'CONTENT': {
        const peek: ParseNode | null = extractNode(source, index, environment);

        if (peek) {
          children.push(peek);
          index = peek.end;

          continue;
        }

        if (source[index]?.type != 'TAG_TAB_SLASHED')
          throw new Error(`Unexpected token <${source[index]?.type ?? 'EOF'}>.`);

        if (source[++index]?.type != 'CLOSING_TAG')
          throw new Error(`Unexpected token <${source[index]?.type ?? 'EOF'}>.`);

        if (source[index].value != tagToken.value)
          throw new Error(`Unexpected closing tag '${source[index].value}'.`);

        mode = 'END_TAG';
        index++;
        break;
      }
      case 'END_TAG':
      case 'START_TAG':
        switch (source[index]?.type) {
          case 'TAG_CAP':
            index++;

            if (mode == 'END_TAG' || !definition && _ELEMENT_OPTIONS[tagToken.value]?.closed)
              break loop;

            mode = 'CONTENT';
            continue;
          case 'TAG_CAP_SLASHED':
            if (mode == 'END_TAG')
              throw new Error(`Unexpected token <${source[index].type}>.`);

            index++;
            closed = true;
            break loop;
          case 'SPACE':
            mode = mode == 'START_TAG' ? 'PARAMETER' : mode;
            index++;
            continue;
        }

        throw new Error(`Unexpected token <${source[index]?.type ?? 'EOF'}>.`);
      case 'PARAMETER':
        if (parameter) {
          const start: number = source.indexOf(parameter);

          if (parameter.directive) {
            parameters.push({
              type: 'DIRECTIVE',
              key: parameter.value,
              name: parameter.directive.name,
              argument: parameter.directive.argument,
              modifiers: parameter.directive.modifiers,
              value: null,
              accessor: false,
              func: false,
              source: [parameter],
              start,
              end: start + 1,
            });
          } else {
            parameters.push({
              type: 'PLAIN',
              name: parameter.value,
              value: null,
              source: [parameter],
              start,
              end: start + 1,
            });
          }

          parameter = null;
        }

        switch (source[index]?.type) {
          case 'PARAMETER_NAME': {
            const start: number = index;

            parameter = source[index++];

            if (source[index]?.type == 'PARAMETER_NAME' || source[index]?.type == 'TAG_CAP' || source[index]?.type == 'TAG_CAP_SLASHED')
              continue;

            if (source[index++]?.type != 'PARAMETER_ASSIGN')
              throw new Error(`Unexpected token <${source[index]?.type ?? 'EOF'}>.`);

            if (source[index]?.type != 'PARAMETER_VALUE')
              throw new Error(`Unexpected token <${source[index]?.type ?? 'EOF'}>.`);

            const token: LexToken = source[index++];

            if (parameter.directive) {
              parameters.push({
                type: 'DIRECTIVE',
                key: parameter.value,
                name: parameter.directive.name,
                argument: parameter.directive.argument,
                modifiers: parameter.directive.modifiers,
                value: token.value,
                accessor: token.code?.accessor ?? false,
                func: token.code?.func ?? false,
                source: source.slice(start, index),
                start,
                end: index,
              });
            } else {
              parameters.push({
                type: 'PLAIN',
                name: parameter.value,
                value: token.value,
                source: source.slice(start, index),
                start,
                end: index,
              });
            }

            parameter = null;
            break;
          }
          case 'TAG_CAP':
          case 'TAG_CAP_SLASHED':
            closed = source[index].type == 'TAG_CAP_SLASHED';
            index++;

            if (closed || !definition && _ELEMENT_OPTIONS[tagToken.value]?.closed)
              break loop;

            mode = closed ? mode : 'CONTENT';
            break;
          default:
            throw new Error(`Unexpected token <${source[index]?.type ?? 'EOF'}>.`);
        }

        break;
    }
  } while (index < source.length);

  for (const node of children) {
    const index: number = children.indexOf(node);
    const previous: ParseNode = children[index - 1];
    const next: ParseNode = children[index + 1];

    if (node.type == 'TEXT' && !node.content.trim() && previous?.type != 'EXPRESSION' && next?.type != 'EXPRESSION')
      children.splice(index, 1);
  }

  return {
    type: 'DOCUMENT',
    tag: tagToken.value,
    definition,
    parameters,
    children,
    closed,
    source: source.slice(start, index),
    start,
    end: index,
  };
}

function parseExpressionStrategyAction(source: LexToken[], index: number): ParseExpressionNode | null {
  const token: LexToken | undefined = source[index];

  if (token?.type != 'EXPRESSION')
    return null;

  return {
    type: 'EXPRESSION',
    code: token.value,
    source: [token],
    start: index,
    end: index + 1,
  };
}

function parseTextStrategyAction(source: LexToken[], index: number): ParseTextNode | null {
  const token: LexToken | undefined = source[index];

  if (token?.type != 'TEXT')
    return null;

  return {
    type: 'TEXT',
    content: token.value,
    source: [token],
    start: index,
    end: index + 1,
  };
}

export function extractEntity(node: ParseNode, options: Pick<EntityOptions, 'environment' | 'target'>): Entity {
  switch (node.type) {
    case 'COMMENT':
      return new Comment(node.content, options);
    case 'DOCUMENT': {
      const newOptions: EntityOptions = { ...options, children: node.children };

      if (node.definition)
        return new Component(node.definition, newOptions);

      return new Element(node.tag, newOptions);
    }
    case 'EXPRESSION':
      return new Expression(node.code, options);
    case 'TEXT':
      return new Text(node.content, options);
  }
}

export function extractNode(source: LexToken[], index: number, environment: Environment): ParseNode | null {
  for (const action of _PARSE_STRATEGIES) {
    const node: ParseNode | null = action(source, index, environment);

    if (node)
      return node;
  }

  return null;
}

export function extractTokens(source: string, index: number, mode: LexMode, exclude?: LexStrategyAction[]): LexStrategyResult | null {
  for (const action of _LEX_STRATEGIES) {
    if (exclude?.includes(action))
      continue;

    const result: LexStrategyResult | null = action(source, index, mode);

    if (result)
      return result;
  }

  return null;
}

export function extractCode(source: string, index: number, terminator?: string): CodeResult {
  const start = index;

  let mode: CodeMode = 'DEFAULT';
  let braces: string = '';
  let code: string = '';
  let accessor: boolean = false;
  let func: boolean = false;
  let terminated: boolean = false;

  do {
    const slice: string = source.slice(index);

    if (!braces && terminator && slice.startsWith(terminator)) {
      terminated = true;
      break;
    }

    let match: RegExpMatchArray | null;

    switch (mode) {
      case 'ACCESSOR':
        if (match = slice.match(/^[A-Za-z_$][A-Za-z\d_$]*(?:\s*\.\s*[A-Za-z_$][A-Za-z\d_$]*)*\s*/)) {
          code += match[0];
          index += match[0].length;
        } else if (match = slice.match(/^\s*\[\s*/)) {
          mode = 'ACCESSOR_INDEX';
          code += match[0];
          index += match[0].length;
        } else if (match = slice.match(/^\s*\/\//)) {
          mode = 'ACCESSOR_COMMENT';
          code += match[0];
          index += match[0].length;
        } else if (match = slice.match(/^\s*\/\*/)) {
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
        if (match = slice.match(/^[([{]/)) {
          braces += match[0];
          code += match[0];
          index += match[0].length;
        } else if (match = slice.match(/^[)\]}]/)) {
          if (braces[0] != _CODE_BRACE_ENDS[match[0]])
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
          code += match[0];
          index += match[0].length;
        } else if (match = slice.match(/^\/\//)) {
          mode = mode == 'ACCESSOR_INDEX' ? 'ACCESSOR_INDEX_COMMENT'
            : (mode == 'ARROW_ARGS' ? 'ARROW_ARGS_COMMENT'
              : (mode == 'ARROW_CONTENT' ? 'ARROW_CONTENT_COMMENT'
                : (mode == 'ARROW_SCOPE' ? 'ARROW_SCOPE_COMMENT'
                  : (mode == 'FUNCTION_ARGS' ? 'FUNCTION_ARGS_COMMENT'
                    : (mode == 'FUNCTION_SCOPE' ? 'FUNCTION_SCOPE_COMMENT' : 'COMMENT')))));
          code += match[0];
          index += match[0].length;
        } else if (match = slice.match(/^\/\*/)) {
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
        if (match = slice.match(/^.*[\r\n]*/)) {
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
        if (match = slice.match(/^.*\*\//)) {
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
        if (match = slice.match(/^.*(['"`])/)) {
          if (match[1] == braces.at(-1)) {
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
        } else if (match = slice.match(/^\\(.)/)) {
          code += match[0];
          index += match[0].length;
        } else if (match = slice.match(/^.*(?<!\\)\$(\{)/)) {
          if (/`$/.test(braces)) {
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
        if (match = slice.match(/^\s*=>\s*/)) {
          mode = 'ARROW_BODY';
          code += match[0];
          index += match[0].length;
        } else
          mode = 'GENERAL';

        break;
      case 'ARROW_BODY':
      case 'FUNCTION_BODY':
        if (match = slice.match(/^\s*(\{)/)) {
          mode = mode == 'ARROW_BODY' ? 'ARROW_SCOPE' : 'FUNCTION_SCOPE';
          braces += match[1];
          code += match[0];
          index += match[0].length;
        } else if (match = slice.match(/^\s*(?=[^\s])?/)) {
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
        if (match = slice.match(/^function(?:\s+[A-Za-z_$][A-Za-z\d_$]*)?\s*\(/)) {
          code += match[0];
          func = true;
          mode = 'FUNCTION_ARGS';
          braces += '(';
          index += match[0].length;
        } else if (match = slice.match(/^[A-Za-z_$][A-Za-z\d_$]*\s*=>\s*/)) {
          func = true;
          mode = 'ARROW_BODY';
          code += match[0];
          index += match[0].length;
        } else if (match = slice.match(/^[A-Za-z_$][A-Za-z\d_$]*(?:\s*\.\s*[A-Za-z_$][A-Za-z\d_$]*)*\s*/)) {
          accessor = true;
          mode = 'ACCESSOR';
          code += match[0];
          index += match[0].length;
        } else if (match = slice.match(/^\s+/)) {
          code += match[0];
          index += match[0].length;
        } else if (match = slice.match(/^\(/)) {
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
        if (match = slice.match(/^[\s]/)) {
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
