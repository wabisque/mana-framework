import { LEX_STRATEGIES } from '#internal/compilation';
import { LexMode, LexStrategy, LexToken, LexExecutionOptions } from './types.ts';

export default class Lexer {
  private readonly _fetch: (index?: number) => LexStrategy | null;
  private _index: number;
  private _mode: LexMode;
  private readonly _source: string;
  private readonly _switch: (mode: LexMode) => void;
  private _tokens?: LexToken[];

  constructor(source: string) {
    this._source = source;

    this._index = 0;
    this._mode = 'DEFAULT';

    this._fetch = (index = this._index) => {
      const options: LexExecutionOptions = {
        mode: this._mode,
        fetch: this._fetch,
        switch: this._switch,
      };
      let found: LexStrategy | null = null;

      for (const strategy of LEX_STRATEGIES) {
        if ((!found || found.priority >= 0 && (strategy.priority > found.priority || strategy.priority < 0)) && strategy.matches(this._source, index, options))
          found = strategy;
      }

      return found;
    };

    this._switch = mode => void (this._mode = mode);
  }

  tokenize(): LexToken[] {
    if (!this._tokens) {
      this._tokens = [];

      while (this._index < this._source.length) {
        const strategy = this._fetch();
        const result = strategy
          ? strategy.execute(this._source, this._index, {
            mode: this._mode,
            fetch: this._fetch,
            switch: this._switch,
          })
          : null;

        if (result) {
          this._index = result.next;
          this._tokens.push(result.token);
        } else
          this._index++;
      }
    }

    return this._tokens;
  }
}
