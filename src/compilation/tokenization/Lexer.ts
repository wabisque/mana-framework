import { LEX_STRATEGIES } from '#internal/compilation';
import { LexMode, LexStrategy, LexToken, LexExecutionOptions } from './types.ts';

export default class Lexer {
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

      for (const strategy of LEX_STRATEGIES) {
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
    }

    return this.tokens;
  }
}
