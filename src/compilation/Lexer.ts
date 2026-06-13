import LexExpressionCapStrategy from './LexExpressionCapStrategy.ts';
import LexExpressionStrategy from './LexExpressionStrategy.ts';
import LexExpressionTabStrategy from './LexExpressionTabStrategy.ts';
import LexTagAssignStrategy from './LexTagAssignStrategy.ts';
import LexTagAttributeStrategy from './LexTagAttributeStrategy.ts';
import LexTagCapStrategy from './LexTagCapStrategy.ts';
import LexTagSpaceStrategy from './LexTagSpaceStrategy.ts';
import LexTagStrategy from './LexTagStrategy.ts';
import LexTagTabStrategy from './LexTagTabStrategy.ts';
import LexTagValueStrategy from './LexTagValueStrategy.ts';
import LexTextStrategy from './LexTextStrategy.ts';
import type { LexMode, LexExecutionOptions, LexStrategy, LexToken } from './types.ts';

export default class Lexer {
  private static readonly strategies: readonly LexStrategy[] = [
    new LexTagTabStrategy,
    new LexTagCapStrategy,
    new LexTagSpaceStrategy,
    new LexTagAssignStrategy,
    new LexTagValueStrategy,
    new LexTagAttributeStrategy,
    new LexTagStrategy,
    new LexExpressionTabStrategy,
    new LexExpressionCapStrategy,
    new LexExpressionStrategy,
    new LexTextStrategy,
  ];

  private readonly fetch: (index?: number) => LexStrategy | null;
  private index: number;
  private mode: LexMode;
  private readonly source: string;
  private readonly switch: (mode: LexMode) => void;
  private tokens?: LexToken[];

  constructor(source: string) {
    this.source = source;

    this.index = 0;
    this.mode = 'DEFAULT';

    this.fetch = (index = this.index) => {
      const options: LexExecutionOptions = {
        mode: this.mode,
        fetch: this.fetch,
        switch: this.switch,
      };
      let found: LexStrategy | null = null;

      for (const strategy of Lexer.strategies) {
        if ((!found || found.priority >= 0 && (strategy.priority > found.priority || strategy.priority < 0)) && strategy.matches(this.source, index, options))
          found = strategy;
      }

      return found;
    };

    this.switch = mode => void (this.mode = mode);
  }

  tokenize(): LexToken[] {
    if (!this.tokens) {
      this.tokens = [];

      while (this.index < this.source.length) {
        const strategy = this.fetch();
        const result = strategy
          ? strategy.execute(this.source, this.index, {
            mode: this.mode,
            fetch: this.fetch,
            switch: this.switch,
          })
          : null;

        if (result) {
          this.index = result.next;
          this.tokens.push(result.token);
        } else
          this.index++;
      }

      if (this.tokens[0]?.type == 'TEXT' && !this.tokens[0].value.trim())
        this.tokens.shift();

      if (this.tokens.at(-1)?.type == 'TEXT' && !this.tokens.at(-1)!.value.trim())
        this.tokens.pop();
    }

    return this.tokens;
  }
}
