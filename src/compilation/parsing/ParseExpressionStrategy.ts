import { LexToken, LexTokenType } from '#compilation/tokenization';
import { ParseExecutionResult, ParseStrategy } from './types.ts';

export default class ParseExpressionStrategy implements ParseStrategy {
  private static readonly _MATCH_ARRAY = [
    'EXPRESSION_TAB',
    'EXPRESSION',
    'EXPRESSION_CAP'
  ] as const satisfies LexTokenType[];

  readonly priority: number;

  constructor() {
    this.priority = 1;
  }

  execute(tokens: LexToken[], index: number): ParseExecutionResult {
    if (!ParseExpressionStrategy._MATCH_ARRAY.every((type, typeIndex) => tokens[index + typeIndex]?.type == type))
      throw new Error('Invalid expression');

    return {
      next: index + ParseExpressionStrategy._MATCH_ARRAY.length,
      node: {
        type: 'EXPRESSION',
        value: tokens[index + 1]!.value,
      },
    };
  }

  matches(tokens: LexToken[], index: number): boolean {
    return tokens[index]?.type == 'EXPRESSION_TAB';
  }
}
