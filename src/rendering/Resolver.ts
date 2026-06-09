import { ParseNode } from '#compilation';
import Component from './Component';
import Expression from './Expression.ts';
import Text from './Text.ts';
import { Entity } from './types.ts';

export default class Resolver {
  private readonly context: Record<string, unknown>;

  constructor(context: Record<string, unknown>) {
    this.context = context;
  }

  resolve(node: ParseNode): Entity {
    switch (node.type) {
      case 'COMPONENT':
        return new Component(node.definition);
      case 'EXPRESSION':
        return new Expression(node.value, this.context);
      case 'TEXT':
        return new Text(node.value);
    }
  }
}
