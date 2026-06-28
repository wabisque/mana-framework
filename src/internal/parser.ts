import {
  LexParameterNameToken,
  LexParameterValueToken,
  LexToken,
  ParseCommentNode,
  ParseDirectiveParameter,
  ParseDocumentNode,
  ParseExpressionNode,
  ParseNode,
  ParseParameter,
  ParseStrategyAction,
  ParseTextNode,
} from '#compile';
import { stringIsKebabParameterName, type Environment } from '#core';
import { stringToCamelCase } from '#util';
import { ELEMENT_CONFIGURATION_MAP } from './document';

type DocumentParseMode = 'CONTENT' | 'END_TAG' | 'START_TAG' | 'PARAMETER';

export const PARSE_REGEXES = {
  document: [
    /^[A-Za-z_$][A-Za-z\d_$]*$/
  ]
};

export const PARSE_STRATEGIES: ParseStrategyAction[] = [
  parseDocumentStrategyAction,
  parseCommentStrategyAction,
  parseExpressionStrategyAction,
  parseTextStrategyAction,
];

function parseCommentStrategyAction(source: LexToken[], index: number): ParseCommentNode | null {
  const token = source[index];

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

  const start = index;
  const tagToken = source[index + 1];

  if (tagToken.type != 'OPENING_TAG')
    throw new Error(`Expected opening tag, found <${tagToken.type}>.`);

  const definition = environment.component(tagToken.value);
  const children: ParseNode[] = [];
  const parameters: ParseParameter[] = [];
  let nameTag: LexParameterNameToken | null = null;
  let mode: DocumentParseMode = 'START_TAG';
  let closed = false;

  const setParameter = (valueTag?: LexParameterValueToken): void => {
    if (valueTag && !nameTag)
      throw new Error('Unexpected value assignment.');

    if (nameTag) {
      const start = source.indexOf(nameTag);
      const end = (valueTag ? source.indexOf(valueTag) : start) + 1

      if (typeof nameTag.value == 'object') {
        for (const parameter of parameters) {
          if (parameter.type == 'DIRECTIVE' && parameter.directive.name == nameTag.value.name && parameter.directive.argument == nameTag.value.argument)
            throw new Error(`Duplicate directive 'm-${nameTag.value.name}${nameTag.value.argument ? `:${nameTag.value.argument}` : ''}'.`);
        }

        if (typeof valueTag?.value == 'string')
          throw new Error('Unexpected value assignment.');

        const token: ParseDirectiveParameter = {
          type: 'DIRECTIVE',
          directive: nameTag.value,
          value: valueTag ? valueTag.value : null,
          source: source.slice(start, end),
          start,
          end,
        };

        if (!token.value && nameTag.value.name == 'bind' && typeof nameTag.value.argument == 'string') {
          const code = stringIsKebabParameterName(nameTag.value.argument) ? stringToCamelCase(nameTag.value.argument) : nameTag.value.argument;

          token.value = {
            code,
            accessor: PARSE_REGEXES.document[0].test(code),
            func: false,
            terminated: true,
            source: nameTag.value.argument,
            start: 0,
            end: nameTag.value.argument.length,
          };
        }

        parameters.push(token);
      } else {
        for (const parameter of parameters) {
          if (parameter.type == 'PLAIN' && parameter.name == nameTag.value)
            throw new Error(`Duplicate directive '${nameTag.value}'.`);
        }

        if (typeof valueTag?.value == 'object' && valueTag.value)
          throw new Error('Unexpected value assignment.');

        parameters.push({
          type: 'PLAIN',
          name: nameTag.value,
          value: valueTag?.value ?? '',
          source: source.slice(start, end),
          start,
          end,
        });
      }

      nameTag = null;
    }
  };

  index += 2;

  loop: do {
    switch (mode) {
      case 'CONTENT': {
        const peek = extractNode(source, index, environment);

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

            if (mode == 'END_TAG' || !definition && ELEMENT_CONFIGURATION_MAP[tagToken.value]?.empty)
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
        setParameter();

        switch (source[index]?.type) {
          case 'PARAMETER_NAME': {
            nameTag = source[index++] as LexParameterNameToken;

            if (source[index]?.type == 'PARAMETER_NAME' || source[index]?.type == 'TAG_CAP' || source[index]?.type == 'TAG_CAP_SLASHED')
              continue;

            if (source[index++]?.type != 'PARAMETER_ASSIGN')
              throw new Error(`Unexpected token <${source[index]?.type ?? 'EOF'}>.`);

            if (source[index]?.type != 'PARAMETER_VALUE')
              throw new Error(`Unexpected token <${source[index]?.type ?? 'EOF'}>.`);

            setParameter(source[index++] as LexParameterValueToken);
            break;
          }
          case 'TAG_CAP':
          case 'TAG_CAP_SLASHED':
            closed = source[index].type == 'TAG_CAP_SLASHED';
            index++;

            if (closed || !definition && ELEMENT_CONFIGURATION_MAP[tagToken.value]?.empty)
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
    const index = children.indexOf(node);
    const previous = children[index - 1];
    const next = children[index + 1];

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
  const token = source[index];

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
  const token = source[index];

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

export function extractNode(source: LexToken[], index: number, environment: Environment): ParseNode | null {
  for (const action of PARSE_STRATEGIES) {
    const node = action(source, index, environment);

    if (node)
      return node;
  }

  return null;
}
