import { LexToken } from '#compilation/tokenization';
import { Environment } from '#core';
import { PARSE_STRATEGIES } from '#internal/compilation';
import { ParseExecutionOptions, ParseNode, ParseStrategy } from './types.ts';

export default class Parser {
  private readonly environment: Environment;
  private readonly fetch: ParseExecutionOptions['fetch'];
  private readonly peek: ParseExecutionOptions['peek'];
  private index: number;
  private nodes?: ParseNode[];
  private readonly tokens: LexToken[];

  constructor(tokens: LexToken[], environment: Environment) {
    this.tokens = tokens;
    this.environment = environment;

    this.index = 0;

    this.fetch = (index = this.index) => {
      const options: ParseExecutionOptions = {
        environment: this.environment,
        fetch: this.fetch,
        peek: this.peek,
      };
      let found: ParseStrategy | null = null;

      for (const strategy of PARSE_STRATEGIES) {
        if ((!found || found.priority >= 0 && (strategy.priority > found.priority || strategy.priority < 0)) && strategy.matches(this.tokens, index, options))
          found = strategy;
      }

      return found;
    };

    this.peek = (index = this.index) => {
      return this.fetch(index)?.execute(this.tokens, index, {
        environment: this.environment,
        fetch: this.fetch,
        peek: this.peek
      }) ?? null;
    };
  }

  parse(): ParseNode[] {
    if (!this.nodes) {
      this.nodes = [];

      while (this.index < this.tokens.length) {
        const strategy = this.fetch();
        const result = strategy
          ? strategy.execute(this.tokens, this.index, {
            environment: this.environment,
            fetch: this.fetch,
            peek: this.peek,
          })
          : null;

        if (result) {
          this.index = result.next;
          this.nodes.push(result.node);
        } else
          this.index++;
      }

      for (const node of this.nodes) {
        const index = this.nodes.indexOf(node);
        const previous = this.nodes[index - 1];
        const next = this.nodes[index + 1];

        if (node.type == 'TEXT' && !node.value.trim() && previous?.type != 'EXPRESSION' && next?.type != 'EXPRESSION')
          this.nodes.splice(index, 1);
      }
    }

    return this.nodes;
  }
}
