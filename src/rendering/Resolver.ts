import type { ParseNode } from '#compilation';
import Component from './Component';
import Element from './Element.ts';
import Expression from './Expression.ts';
import Text from './Text.ts';
import type { Entity, EntityProxiedContext } from './types.ts';

export default class Resolver {
  private readonly context: EntityProxiedContext;

  constructor(context: EntityProxiedContext) {
    this.context = context;
  }

  resolve(node: ParseNode): Entity {
    switch (node.type) {
      case 'COMPONENT':
        return new Component(node.definition);
      case 'ELEMENT':
        return new Element(node.tag, {
          attributes: node.attributes,
          children: node.children,
          context: this.context,
        });
      case 'EXPRESSION':
        return new Expression(node.value, this.context);
      case 'TEXT':
        return new Text(node.value);
    }
  }
}
