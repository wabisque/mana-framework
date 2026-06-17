import { LexToken } from '#compilation/tokenization';
import { Environment } from '#core';
import { PARSE_STRATEGIES } from '#internal/compilation';
import { ParseExecutionOptions, ParseNode, ParseStrategy } from './types.ts';

export default class Parser {
  private readonly _environment: Environment;
  private readonly _fetch: ParseExecutionOptions['fetch'];
  private readonly _peek: ParseExecutionOptions['peek'];
  private _index: number;
  private _nodes?: ParseNode[];
  private readonly _tokens: LexToken[];

  constructor(tokens: LexToken[], environment: Environment) {
    this._tokens = tokens;
    this._environment = environment;

    this._index = 0;

    this._fetch = (index = this._index) => {
      const options: ParseExecutionOptions = {
        environment: this._environment,
        fetch: this._fetch,
        peek: this._peek,
      };
      let found: ParseStrategy | null = null;

      for (const strategy of PARSE_STRATEGIES) {
        if ((!found || found.priority >= 0 && (strategy.priority > found.priority || strategy.priority < 0)) && strategy.matches(this._tokens, index, options))
          found = strategy;
      }

      return found;
    };

    this._peek = (index = this._index) => {
      return this._fetch(index)?.execute(this._tokens, index, {
        environment: this._environment,
        fetch: this._fetch,
        peek: this._peek
      }) ?? null;
    };
  }

  parse(): ParseNode[] {
    if (!this._nodes) {
      this._nodes = [];

      while (this._index < this._tokens.length) {
        const strategy = this._fetch();
        const result = strategy
          ? strategy.execute(this._tokens, this._index, {
            environment: this._environment,
            fetch: this._fetch,
            peek: this._peek,
          })
          : null;

        if (result) {
          this._index = result.next;
          this._nodes.push(result.node);
        } else
          this._index++;
      }

      for (const node of this._nodes) {
        const index = this._nodes.indexOf(node);
        const previous = this._nodes[index - 1];
        const next = this._nodes[index + 1];

        if (node.type == 'TEXT' && !node.value.trim() && previous?.type != 'EXPRESSION' && next?.type != 'EXPRESSION')
          this._nodes.splice(index, 1);
      }
    }

    return this._nodes;
  }
}
