import type { LexToken, LexTokenType, ParseExecutionResult, ParseStrategy } from './types.ts';

export default class ParseExpressionStrategy implements ParseStrategy {
  private static readonly MATCH_ARRAY = [
    'EXPRESSION_TAB',
    'EXPRESSION',
    'EXPRESSION_CAP'
  ] as const satisfies LexTokenType[];

  readonly priority: number;

  constructor() {
    this.priority = 0;
  }

  execute(tokens: LexToken[], index: number): ParseExecutionResult {
    if (!ParseExpressionStrategy.MATCH_ARRAY.every((type, typeIndex) => tokens[index + typeIndex]?.type == type))
      throw new Error('Invalid expression');

    return {
      next: index + 1,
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
