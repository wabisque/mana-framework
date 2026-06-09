import ParseExpressionStrategy from './ParseExpressionStrategy.ts';
import ParseTextStrategy from './ParseTextStrategy.ts';
import type { LexToken, ParseNode, ParseStrategy } from './types.ts';

export default class Parser {
  private static readonly strategies: readonly ParseStrategy[] = [
    new ParseExpressionStrategy,
    new ParseTextStrategy,
  ] as const;

  private index: number;
  private nodes?: ParseNode[];
  private readonly strategy: (index?: number) => ParseStrategy | null;
  private readonly tokens: LexToken[];

  constructor(tokens: LexToken[]) {
    this.tokens = tokens;

    this.index = 0;

    this.strategy = (index = this.index) => {
      let found: ParseStrategy | null = null;

      for (const strategy of Parser.strategies) {
        if (strategy.matches(this.tokens, index) && (found === null || strategy.priority > found.priority))
          found = strategy;
      }

      return found;
    };
  }

  parse(): ParseNode[] {
    if (!this.nodes) {
      this.nodes = [];

      while (this.index < this.tokens.length) {
        const strategy = this.strategy();
        const result = strategy
          ? strategy.execute(this.tokens, this.index)
          : null;

        if (result) {
          this.index = result.next;
          this.nodes.push(result.node);
        } else
          this.index++;
      }
    }

    return this.nodes;
  }
}
