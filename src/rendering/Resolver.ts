import type { ParseNode } from '#compilation';
import Component from './Component';
import Element from './Element.ts';
import Expression from './Expression.ts';
import Text from './Text.ts';
import type { ComponentDefinition, Entity, EntityOptions, EntityProxiedContext } from './types.ts';

export default class Resolver {
  private readonly context: EntityProxiedContext;
  private readonly registry: Readonly<Record<string, ComponentDefinition>>;

  constructor(options: Pick<EntityOptions, 'context' | 'registry'>) {
    this.context = options.context;
    this.registry = options.registry;
  }

  resolve(node: ParseNode): Entity {
    const options = {
      attributes: 'attributes' in node ? node.attributes : {},
      children: 'children' in node ? node.children : undefined,
      context: this.context,
      registry: this.registry,
    } satisfies EntityOptions;

    switch (node.type) {
      case 'COMPONENT':
        return new Component(node.definition, options);
      case 'ELEMENT':
        return new Element(node.tag, options);
      case 'EXPRESSION':
        return new Expression(node.value, options);
      case 'TEXT':
        return new Text(node.value);
    }
  }
}
