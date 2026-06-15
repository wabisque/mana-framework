import { LexToken } from '#compilation/tokenization';
import { ParseExecutionResult, ParseStrategy } from './types.ts';

export default class ParseTextStrategy implements ParseStrategy {
  readonly priority: number;

  constructor() {
    this.priority = 0;
  }

  execute(tokens: LexToken[], index: number): ParseExecutionResult {
    return {
      next: index + 1,
      node: {
        type: 'TEXT',
        value: tokens[index]!.value,
      },
    };
  }

  matches(tokens: LexToken[], index: number): boolean {
    return tokens[index]?.type == 'TEXT';
  }
}
