import { LexToken, ParseNode } from '#compile';
import { type Environment } from '#core';
import { extractNode } from '#internal/compiler';

export default class Parser {
  private readonly _environment: Environment;
  private _index: number;
  private _nodes?: ParseNode[];
  private readonly _source: LexToken[];

  constructor(source: LexToken[], environment: Environment) {
    this._source = source;
    this._environment = environment;

    this._index = 0;
  }

  parse(): ParseNode[] {
    if (!this._nodes) {
      this._nodes = [];

      do {
        const node: ParseNode | null = extractNode(this._source, this._index, this._environment);

        if (node) {
          this._nodes.push(node);
          this._index = node.end;

          continue;
        }

        this._index++;
      } while (this._index < this._source.length);

      for (const node of this._nodes) {
        const index: number = this._nodes.indexOf(node);
        const previous: ParseNode | undefined = this._nodes[index - 1];
        const next: ParseNode | undefined = this._nodes[index + 1];

        if (node.type == 'TEXT' && !node.content.trim() && previous?.type != 'EXPRESSION' && next?.type != 'EXPRESSION')
          this._nodes.splice(index, 1);
      }
    }

    return this._nodes;
  }
}
