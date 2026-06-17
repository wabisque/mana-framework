import { LexToken } from '#compilation/tokenization';
import { isAutoClosing } from '#internal/compilation';
import {
  ParseParameter,
  ParseExecutionOptions,
  ParseExecutionResult,
  ParseNode,
  ParseStrategy
} from './types.ts';

type ExecutionMode = 'CONTENT' | 'END' | 'END_TAG' | 'PARAMETER' | 'PARAMETER_ASSIGNED' | 'PARAMETER_WAITING';

export default class ParseDocumentStrategy implements ParseStrategy {
  readonly priority: number;

  constructor() {
    this.priority = 1;
  }

  execute(tokens: LexToken[], index: number, options: ParseExecutionOptions): ParseExecutionResult {
    const tag = tokens[++index];

    if (tag.type == 'VOID_TAG')
      throw new Error('Invalid tag name');

    const definition = options.environment.resolveComponent(tag.value);
    const parameters: ParseParameter[] = [];
    const children: ParseNode[] = [];

    let mode: ExecutionMode = 'PARAMETER';
    let assigned = false;
    let name: LexToken | null = null;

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
            case 'SPACE':
              index++;

              if (token.type == 'TAG_CAP')
                break loop;

              break;
            default:
              throw new Error(`Unexpected token ${token.type}`);
          }
        case 'PARAMETER':
        case 'PARAMETER_WAITING':
          switch (token.type) {
            case 'SPACE':
              break;
            case 'PARAMETER_NAME':
            case 'TAG_CAP':
            case 'TAG_SLASHED_CAP':
            case 'TAG_VALUE':
              if (mode == 'PARAMETER' && token.type == 'TAG_VALUE')
                throw new Error(`Unexpected token ${token.type}`);

              if (name) {
                parameters.push({
                  name: name.value,
                  value: token.type == 'TAG_VALUE' ? token.value : '',
                  assigned,
                });
              }

              mode = token.type == 'TAG_CAP' ? 'CONTENT' : mode;
              name = token.type == 'PARAMETER_NAME' ? token : null;
              assigned = false;

              if (token.type == 'TAG_SLASHED_CAP' || token.type == 'TAG_CAP' && !definition && isAutoClosing(tag.value)) {
                index++;

                break loop;
              }

              break;
            case 'PARAMETER_ASSIGNMENT':
            default:
              if (!name)
                throw new Error(`Unexpected token ${token.type}`);

              mode = token.type == 'PARAMETER_ASSIGNMENT' ? 'PARAMETER_ASSIGNED' : mode;
          }

          index++;
          break;
        case 'PARAMETER_ASSIGNED':
          assigned = true;

          switch (token.type) {
            case 'TAG_CAP':
            case 'TAG_SLASHED_CAP':
            case 'TAG_VALUE':
              parameters.push({
                name: name!.value,
                value: token.type == 'TAG_VALUE' ? token.value : '',
                assigned,
              });

              mode = token.type == 'TAG_CAP' ? 'CONTENT' : 'PARAMETER';
              name = null;
              assigned = false;

              if (token.type == 'TAG_SLASHED_CAP' || token.type == 'TAG_CAP' && !definition && isAutoClosing(tag.value)) {
                index++;

                break loop;
              }

              break;
            case 'SPACE':
              mode = 'PARAMETER_WAITING';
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
        parameters,
        children,
      };
    } else {
      node = {
        type: 'ELEMENT',
        tag: tag.value,
        parameters,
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
}
