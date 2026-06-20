import { ParseNode } from '#compile';
import { ComponentContext, type Entity, EntityOptions } from '#core';
import { extractEntity } from '#internal/compiler';

export default class Renderer<TContext extends ComponentContext> {
  private _entities?: Entity[];
  private readonly _options;
  private readonly _source;

  constructor(source: ParseNode[], options: Pick<EntityOptions, 'environment' | 'target'>) {
    this._source = source;
    this._options = options;
  }

  render() {
    if (!this._entities) {
      this._entities = [];

      for (const node of this._source)
        this._entities.push(extractEntity(node, this._options));
    }

    return this._entities;
  }
}
