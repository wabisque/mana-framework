import type { ParseNode } from '#compilation';
import Resolver from './Resolver.ts';
import type { Entity, EntityProxiedContext } from './types.ts';

export default class Renderer {
  private readonly context: EntityProxiedContext;
  private entities?: Entity[];
  private readonly nodes: ParseNode[];
  private readonly resolver: Resolver;

  constructor(nodes: ParseNode[], context: EntityProxiedContext) {
    this.nodes = nodes;
    this.context = context;

    this.resolver = new Resolver(this.context);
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
