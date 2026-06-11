import { ComponentDefinition, ComponentRegistry } from '#rendering';
import { toKebabCase } from '#util';
import ParseDocumentStrategy from './ParseDocumentStrategy.ts';
import ParseExpressionStrategy from './ParseExpressionStrategy.ts';
import ParseTextStrategy from './ParseTextStrategy.ts';
import type { LexToken, ParseExecutionOptions, ParseExecutionResult, ParseNode, ParserOptions, ParseStrategy } from './types.ts';

export default class Parser {
  private static readonly strategies: readonly ParseStrategy[] = [
    new ParseDocumentStrategy,
    new ParseExpressionStrategy,
    new ParseTextStrategy,
  ] as const;

  private readonly define: (name: string) => ComponentDefinition | null;
  private readonly fetch: (index?: number) => ParseStrategy | null;
  private readonly globalRegistry: ComponentRegistry;
  private readonly localRegistry: ComponentRegistry;
  private readonly peek: (index?: number) => ParseExecutionResult | null;
  private index: number;
  private nodes?: ParseNode[];
  private readonly tokens: LexToken[];

  constructor(tokens: LexToken[], options: ParserOptions) {
    this.tokens = tokens;
    this.globalRegistry = options.globalRegistry;
    this.localRegistry = options.localRegistry ?? Object.create(null);

    this.index = 0;

    this.define = name => {
      name = toKebabCase(name);

      for (const key in this.localRegistry) {
        if (name == toKebabCase(key))
          return this.localRegistry[key];
      }

      for (const key in this.globalRegistry) {
        if (name == toKebabCase(key))
          return this.globalRegistry[key];
      }

      return null;
    };

    this.fetch = (index = this.index) => {
      const options: ParseExecutionOptions = {
        define: this.define,
        fetch: this.fetch,
        peek: this.peek,
      };
      let found: ParseStrategy | null = null;

      for (const strategy of Parser.strategies) {
        if ((!found || found.priority >= 0 && (strategy.priority > found.priority || strategy.priority < 0)) && strategy.matches(this.tokens, index, options))
          found = strategy;
      }

      return found;
    };

    this.peek = (index = this.index) => {
      return this.fetch(index)?.execute(this.tokens, index, {
        define: this.define,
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
            define: this.define,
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
    }

    return this.nodes;
  }
}
