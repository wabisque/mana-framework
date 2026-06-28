import { ParseNode } from '#compile';
import {
  Comment,
  Component,
  Element,
  type Entity,
  EntityOptions,
  Expression,
  Text,
} from '#core';

export function extractEntity(node: ParseNode, options: Pick<EntityOptions, 'environment' | 'target'>): Entity {
  switch (node.type) {
    case 'COMMENT':
      return new Comment(node.content, options);
    case 'DOCUMENT': {
      const newOptions: EntityOptions = {
        ...options,
        parameters: node.parameters,
        children: node.children,
      };

      if (node.definition)
        return new Component(node.definition, newOptions);

      return new Element(node.tag, newOptions);
    }
    case 'EXPRESSION':
      return new Expression(node.code, options);
    case 'TEXT':
      return new Text(node.content, options);
  }
}
