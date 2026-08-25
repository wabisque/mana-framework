import type {
  CodeExtract,
  DirectiveValidatorScope,
  LexDocumentTagToken,
  LexParameterCustomDirectiveToken,
  LexParameterDirectiveToken,
  LexParameterNameToken,
  LexParameterValueToken,
  LexTagCapToken,
  LexToken,
  ParseNode,
  ParseParameter
} from '#render';

type DocumentParseMode = 'CONTENT' | 'END_TAG' | 'START_TAG' | 'PARAMETERS';

export default class Parser {
  private readonly _tokens: LexToken[];

  private _index: number;
  private _nodes?: ParseNode[];

  constructor(tokens: LexToken[]) {
    this._tokens = tokens;

    this._index = 0;
  }

  execute(): ParseNode[] {
    if (!this._nodes) {
      this._nodes = [];

      while (this._index < this._tokens.length) {
        const node = this._extract();

        this._nodes.push(node);

        this._index = node.end;
      }

      for (const node of this._nodes) {
        const index = this._nodes.indexOf(node);
        const previous = this._nodes.at(index - 1);
        const next = this._nodes.at(index + 1);

        if (node.type == 'TEXT' && !node.content.trim() && previous?.type != 'EXPRESSION' && next?.type != 'EXPRESSION')
          this._nodes.splice(index, 1);
      }
    }

    return this._nodes;
  }

  private _extract(): ParseNode {
    const args = [this._tokens, this._index] as const;

    for (const extractor of Parser._EXTRACTORS) {
      const node = extractor.call(Parser, ...args);

      if (node)
        return node;
    }

    throw new Error(`Parser error at ${this._index}: '${this._tokens[this._index]?.source ?? ''}'.`);
  }


  // ----- //


  private static readonly _EXTRACTORS = [
    this._extractComment,
    this._extractContent,
    this._extractExpression,
    this._extractText,
    this._extractDocument,
  ] as const;

  private static _extractComment(tokens: LexToken[], index: number): ParseNode | null {
    const token = tokens[index];

    if (token?.type != 'COMMENT')
      return null;

    return {
      type: 'COMMENT',
      content: token.content,
      source: [token],
      start: index,
      end: index + 1,
    };
  }

  private static _extractContent(tokens: LexToken[], index: number): ParseNode | null {
    const token = tokens[index];

    if (token?.type != 'CONTENT')
      return null;

    return {
      type: 'CONTENT',
      code: token.code,
      source: [token],
      start: index,
      end: index + 1,
    };

  }

  private static _extractDocument(tokens: LexToken[], index: number): ParseNode | null {
    const tab = tokens.at(index);

    if (tab?.type != 'TAG_TAB' || tab.slashed)
      return null;

    const start = index;
    const openingTag = tokens[index + 1] as LexDocumentTagToken;
    const children: ParseNode[] = [];
    const parameters: ParseParameter[] = [];
    let closed = false;
    let mode: DocumentParseMode = 'START_TAG';

    index += 2;

    main: do {
      switch (mode) {
        case 'CONTENT': {
          let next: ParseNode | null = null;

          for (const extractor of Parser._EXTRACTORS) {
            if (next = extractor.call(this, tokens, index))
              break;
          }

          if (next) {
            children.push(next);

            index = next.end;

            continue;
          }

          const token = tokens[index];

          if (token?.type != 'TAG_TAB' || !token.slashed)
            throw new Error(`Parser error at ${index}: '${token?.source ?? ''}'.`);

          index += 2;
          mode = 'END_TAG';

          break;
        }
        case 'END_TAG':
        case 'START_TAG': {
          const token = tokens[index];

          if (token?.type == 'TAG_CAP') {
            index++;
            closed = mode == 'START_TAG' && (token.slashed || openingTag.type == 'ELEMENT_TAG' && !!openingTag.configuration.sealed);

            if (mode == 'END_TAG' || closed)
              break main;

            if (!closed)
              mode = 'CONTENT';

            continue;
          }

          mode = 'PARAMETERS';

          break;
        }
        case 'PARAMETERS': {
          const token = tokens[index] as LexParameterCustomDirectiveToken | LexParameterDirectiveToken | LexParameterNameToken | LexTagCapToken;

          if (token?.type == 'TAG_CAP') {
            index++;
            closed = token.slashed || openingTag.type == 'ELEMENT_TAG' && !!openingTag.configuration.sealed;

            if (!closed)
              mode = 'CONTENT';

            if (closed)
              break main;

            continue;
          }

          const value = token.assigned ? tokens[++index] as LexParameterValueToken : null;

          switch (token.type) {
            case 'PARAMETER_CUSTOM_DIRECTIVE':
              if (parameters.some(parameter => parameter.type == 'CUSTOM_DIRECTIVE' && parameter.name == token.name && parameter.argument == token.argument))
                throw new Error(`Duplicate custom directive 'm-${token.name}${token.argument ? `:${token.argument}` : ''}'.`);

              break;
            case 'PARAMETER_DIRECTIVE': {
              const scope: DirectiveValidatorScope = openingTag.type == 'COMPONENT_TAG' ? 'COMPONENT' : 'ELEMENT';
              let parameter = token;

              if (scope == 'COMPONENT' && parameter.name == 'model' && !parameter.argument)
                parameter = { ...token, argument: 'model-value' };

              if (parameters.some(other => other.type == 'DIRECTIVE' && other.name == parameter.name && other.argument == parameter.argument))
                throw new Error(`Duplicate directive 'm-${parameter.name}${parameter.argument ? `:${parameter.argument}` : ''}'.`);

              if ((typeof parameter.argument == 'string' || !parameter.argument)
                && parameter.definition.validator
                && !parameter.definition.validator(scope, parameter.argument, (value?.value ?? null) as CodeExtract | null))
                throw new Error(`Invalid argument directive 'm-${parameter.name}${parameter.argument ? `:${parameter.argument}` : ''}'.`);

              if (parameters.some(other => other.type == 'DIRECTIVE'
                && other.definition.control
                && parameter.definition.control))
                throw new Error(`Multiple control directives detected.`);

              if ('configuration' in parameter) {
                if (parameter.name == 'bind' && parameters.some(other => other.type == 'PLAIN' && other.name == parameter.argument) && !parameter.configuration?.combinator)
                  throw new Error(`The argument of the bind directive cannot be used together with the attribute '${parameter.argument}'.`);
              }

              break;
            }
            case 'PARAMETER_NAME':
              if (parameters.some(other => other.type == 'PLAIN' && other.name == token.name))
                throw new Error(`Duplicate attribute '${token.name}'.`);

              if (parameters.some(other => other.type == 'DIRECTIVE' && other.name == 'bind' && other.argument == token.name) && !token.configuration?.combinator)
                throw new Error(`The attribute '${token.name}' cannot be used together with the bind directive.`);

              break;
          }

          if (token.type == 'PARAMETER_NAME') {
            parameters.push({
              type: 'PLAIN',
              name: token.name,
              value: (value?.value ?? null) as string | null,
              configuration: token.configuration,
              source: [token, value].filter(Boolean) as LexToken[],
              start: index,
              end: ++index + (value ? 1 : 0),
            });
          } else {
            parameters.push({
              type: token.type == 'PARAMETER_CUSTOM_DIRECTIVE' ? 'CUSTOM_DIRECTIVE' : 'DIRECTIVE',
              name: token.name,
              argument: token.argument,
              modifiers: token.modifiers,
              value: (value?.value ?? null) as CodeExtract | null,
              definition: token.definition,
              ...token.type == 'PARAMETER_DIRECTIVE' && 'configuration' in token
                ? { configuration: token.configuration }
                : {},
              source: [token, value].filter(Boolean) as LexToken[],
              start: index,
              end: ++index + (value ? 1 : 0),
            } as ParseParameter);
          }

          break;
        }
      }
    } while (index < tokens.length);

    for (let index = 0; index < children.length; index++) {
      const node = children[index];
      const previous = children[index - 1];
      const next = children[index + 1];

      if (node.type == 'TEXT' && !node.content.trim() && previous?.type != 'EXPRESSION' && next?.type != 'EXPRESSION')
        children.splice(index--, 1);
    }

    return {
      type: openingTag.type == 'ARTEFACT_TAG' ? openingTag.configuration.type
        : (openingTag.type == 'COMPONENT_TAG' ? 'COMPONENT' : 'ELEMENT'),
      tag: openingTag.tag,
      ...openingTag.type == 'COMPONENT_TAG'
        ? { definition: openingTag.definition }
        : { configuration: openingTag.configuration },
      parameters,
      ...openingTag.type == 'ARTEFACT_TAG' && openingTag.configuration.raw
        ? { content: children.find(child => child.type == 'CONTENT')!.code }
        : { children },
      source: tokens.slice(start, index),
      start,
      end: index,
    } as ParseNode;
  }

  private static _extractExpression(tokens: LexToken[], index: number): ParseNode | null {
    const token = tokens[index];

    if (token?.type != 'EXPRESSION')
      return null;

    return {
      type: 'EXPRESSION',
      code: token.code,
      source: [token],
      start: index,
      end: index + 1,
    };
  }

  private static _extractText(tokens: LexToken[], index: number): ParseNode | null {
    const token = tokens[index];

    if (token?.type != 'TEXT')
      return null;

    return {
      type: 'TEXT',
      content: token.content,
      source: [token],
      start: index,
      end: index + 1,
    };
  }
}
