import { ParseNode } from '#compilation';
import { type Environment } from '#core';
import { Component, Element, Entity, EntityOptions, Expression, Text } from '#rendering/entity';

export default class Resolver {
  private readonly _environment: Environment;
  private readonly _target: ParentNode;

  constructor(options: Pick<EntityOptions, 'environment' | 'target'>) {
    this._environment = options.environment;
    this._target = options.target;
  }

  resolve(node: ParseNode): Entity {
    const options: EntityOptions = {
      children: 'children' in node ? node.children : undefined,
      environment: this._environment,
      target: this._target,
    };

    if ('parameters' in node)
      options.parameters = node.parameters;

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
