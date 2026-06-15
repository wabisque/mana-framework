import { ParseNode } from '#compilation';
import { type Environment } from '#core';
import { Component, Element, Entity, EntityOptions, Expression, Text } from '#rendering/entity';

export default class Resolver {
  private readonly environment: Environment;
  private readonly target: ParentNode;

  constructor(options: Pick<EntityOptions, 'environment' | 'target'>) {
    this.environment = options.environment;
    this.target = options.target;
  }

  resolve(node: ParseNode): Entity {
    const options = {
      attributes: 'attributes' in node ? node.attributes : {},
      children: 'children' in node ? node.children : undefined,
      environment: this.environment,
      target: this.target,
    } satisfies EntityOptions;

    switch (node.type) {
      case 'COMPONENT':
        return new Component(node.definition, options);
      case 'ELEMENT':
        return new Element(node.tag, options);
      case 'EXPRESSION':
        return new Expression(node.value, options);
      case 'TEXT':
        return new Text(node.value, options);
    }
  }
}
