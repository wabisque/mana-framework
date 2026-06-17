import { ParseNode } from '#compilation';
import { Entity, EntityOptions } from '#rendering/entity';
import Resolver from './Resolver.ts';

export default class Renderer {
  private _entities?: Entity[];
  private readonly _nodes: ParseNode[];
  private readonly _resolver: Resolver;

  constructor(nodes: ParseNode[], options: Pick<EntityOptions, 'environment' | 'target'>) {
    this._nodes = nodes;

    this._resolver = new Resolver(options);
  }

  render(): Entity[] {
    if (!this._entities) {
      this._entities = [];

      for (const node of this._nodes)
        this._entities.push(this._resolver.resolve(node));
    }

    return this._entities;
  }
}
