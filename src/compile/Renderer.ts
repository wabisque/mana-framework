import { ParseNode } from '#compile';
import { type Entity, EntityOptions } from '#core';
import { extractEntity } from '#internal/compiler';

export default class Renderer {
  private _entities?: Entity[];
  private readonly _options: Pick<EntityOptions, 'environment' | 'target'>;
  private readonly _source: ParseNode[];

  constructor(source: ParseNode[], options: Pick<EntityOptions, 'environment' | 'target'>) {
    this._source = source;
    this._options = options;
  }

  render(): Entity[] {
    if (!this._entities) {
      this._entities = [];

      for (const node of this._source)
        this._entities.push(extractEntity(node, this._options));
    }

    return this._entities;
  }
}
