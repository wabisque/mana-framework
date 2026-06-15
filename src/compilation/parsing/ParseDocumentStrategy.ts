import { LexToken } from '#compilation/tokenization';
import { ParseAttributeMap, ParseExecutionOptions, ParseExecutionResult, ParseNode, ParseStrategy } from './types.ts';

type ExecutionMode = 'CONTENT' | 'END' | 'END_TAG' | 'PROP' | 'PROP_ASSIGNED' | 'PROP_WAITING';

export default class ParseDocumentStrategy implements ParseStrategy {
  private static readonly CONTENTLESS_TAGS: string[] = [
    'input',
  ];

  readonly priority: number;

  constructor() {
    this.priority = 1;
  }

  execute(tokens: LexToken[], index: number, options: ParseExecutionOptions): ParseExecutionResult {
    const tag = tokens[++index];

    if (tag.type == 'VOID_TAG')
      throw new Error('Invalid tag name');

    const definition = options.environment.resolveComponent(tag.value);
    const attributes: ParseAttributeMap = {};
    const children: ParseNode[] = [];
    let mode: ExecutionMode = 'PROP';
    let prop: LexToken | null = null;

    index++;

    loop: do {
      const token = tokens[index];

      switch (mode) {
        case 'CONTENT': {
          const result = options.peek(index);

          if (result) {
            children.push(result.node);
            index = result.next;

            continue loop;
          }

          if (token.type == 'TAG_SLASHED_TAB') {
            mode = 'END';
            index++;

            continue loop;
          }

          throw new Error(`Unexpected token ${token.type}`);
        }
        case 'END':
          if (token.type == 'TAG' && token.value == tag.value) {
            mode = 'END_TAG';
            index++;

            continue loop;
          }

          throw new Error(`Unexpected token ${token.type}`);
        case 'END_TAG':
          switch (token.type) {
            case 'TAG_CAP':
            case 'TAG_SPACE':
              index++;

              if (token.type == 'TAG_CAP')
                break loop;

              break;
            default:
              throw new Error(`Unexpected token ${token.type}`);
          }
        case 'PROP':
        case 'PROP_WAITING':
          switch (token.type) {
            case 'TAG_SPACE':
              break;
            case 'TAG_ATTRIBUTE':
            case 'TAG_CAP':
            case 'TAG_SLASHED_CAP':
            case 'TAG_VALUE':
              if (mode == 'PROP' && token.type == 'TAG_VALUE')
                throw new Error(`Unexpected token ${token.type}`);

              if (prop && !Object.hasOwn(attributes, prop.value))
                attributes[prop.value] = token.type == 'TAG_VALUE' ? token.value : '';

              mode = token.type == 'TAG_CAP' ? 'CONTENT' : mode;
              prop = token.type == 'TAG_ATTRIBUTE' ? token : null;

              if (token.type == 'TAG_SLASHED_CAP' || token.type == 'TAG_CAP' && !definition && this.isContentless(tag.value)) {
                index++;

                break loop;
              }

              break;
            case 'TAG_ASSIGN':
            default:
              if (!prop)
                throw new Error(`Unexpected token ${token.type}`);

              mode = token.type == 'TAG_ASSIGN' ? 'PROP_ASSIGNED' : mode;
          }

          index++;
          break;
        case 'PROP_ASSIGNED':
          switch (token.type) {
            case 'TAG_CAP':
            case 'TAG_SLASHED_CAP':
            case 'TAG_VALUE':
              if (!Object.hasOwn(attributes, prop!.value))
                attributes[prop!.value] = token.type == 'TAG_VALUE' ? token.value : '';

              mode = token.type == 'TAG_CAP' ? 'CONTENT' : 'PROP';
              prop = null;

              if (token.type == 'TAG_SLASHED_CAP' || token.type == 'TAG_CAP' && !definition && this.isContentless(tag.value)) {
                index++;

                break loop;
              }

              break;
            case 'TAG_SPACE':
              mode = 'PROP_WAITING';
              break;
            default:
              throw new Error(`Unexpected token ${token.type}`);
          }

          index++;
          break;
      }
    } while (index < tokens.length);

    for (const node of children) {
      const index = children.indexOf(node);
      const previous = children[index - 1];
      const next = children[index + 1];

      if (node.type == 'TEXT' && !node.value.trim() && previous?.type != 'EXPRESSION' && next?.type != 'EXPRESSION')
        children.splice(index, 1);
    }

    let node: ParseNode;

    if (definition) {
      node = {
        type: 'COMPONENT',
        definition,
        tag: tag.value,
        attributes,
        children,
      };
    } else {
      node = {
        type: 'ELEMENT',
        tag: tag.value,
        attributes,
        children,
      };
    }

    return {
      next: index,
      node,
    };
  }

  matches(tokens: LexToken[], index: number): boolean {
    return tokens[index]?.type == 'TAG_TAB' && (tokens[index + 1]?.type == 'TAG' || tokens[index + 1]?.type == 'VOID_TAG');
  }

  private isContentless(tag: string): boolean {
    return ParseDocumentStrategy.CONTENTLESS_TAGS.includes(tag);
  }
}
