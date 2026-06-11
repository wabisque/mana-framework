import type { ParseNode } from '#compilation';
import Resolver from './Resolver.ts';
import type { ComponentRegistry, Entity, EntityOptions, EntityProxiedContext } from './types.ts';

export default class Renderer {
  private readonly context: EntityProxiedContext;
  private entities?: Entity[];
  private readonly nodes: ParseNode[];
  private readonly registry: ComponentRegistry;
  private readonly resolver: Resolver;

  constructor(nodes: ParseNode[], options: Pick<EntityOptions, 'context' | 'registry'>) {
    this.nodes = nodes;
    this.context = options.context;
    this.registry = options.registry;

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
