import { ParseNode } from '#compilation';
import { Entity, EntityOptions } from '#rendering/entity';
import Resolver from './Resolver.ts';

export default class Renderer {
  private entities?: Entity[];
  private readonly nodes: ParseNode[];
  private readonly resolver: Resolver;

  constructor(nodes: ParseNode[], options: Pick<EntityOptions, 'environment' | 'target'>) {
    this.nodes = nodes;

    this.resolver = new Resolver(options);
  }

  render(): Entity[] {
    if (!this.entities) {
      this.entities = [];

      for (const node of this.nodes)
        this.entities.push(this.resolver.resolve(node));
    }

    return this.entities;
  }
}
