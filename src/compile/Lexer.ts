import { LexMode, LexStrategyResult, LexToken } from '#compile';
import { extractTokens } from '#internal/compiler';

export default class Lexer {
  private _index: number;
  private _mode: LexMode;
  private readonly _source: string;
  private _tokens?: LexToken[];

  constructor(source: string) {
    this._source = source;

    this._mode = 'DEFAULT';
    this._index = 0;
  }

  tokenize(): LexToken[] {
    if (!this._tokens) {
      this._tokens = [];

      do {
        const result: LexStrategyResult | null = extractTokens(this._source, this._index, this._mode);

        if (result) {
          this._tokens.push(...result.tokens);
          this._mode = result.mode ?? this._mode;
          this._index = Math.max(...result.tokens.map(token => token.end));

          continue;
        }

        throw new Error(`Tokenizer error at ${this._index}: '${this._source[this._index]}'.`);
      } while (this._index < this._source.length);
    }

    return this._tokens;
  }
}
