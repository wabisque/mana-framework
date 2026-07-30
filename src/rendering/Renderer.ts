import { Comment, Component, Element, Expression, Text, type Entity, type EntityOptions, type Environment } from '#engine';
import { ParseNode } from '#rendering';
import Lexer from '#rendering/Lexer';
import Parser from '#rendering/Parser';

export default class Renderer {
  private _entities?: Entity[];
  private readonly _environment: Environment;
  private readonly _nodes: ParseNode[];
  private readonly _target: ParentNode;

  constructor(nodes: ParseNode[], options: Pick<EntityOptions, 'environment' | 'target'>) {
    this._nodes = nodes;
    this._environment = options.environment;
    this._target = options.target;
  }

  execute(): Entity[] {
    if (this._entities)
      return this._entities;

    this._entities = [];

    const options = {
      environment: this._environment,
      target: this._target
    };

    for (const node of this._nodes) {
      switch (node.type) {
        case 'COMMENT':
          this._entities.push(new Comment(node.content, options));
          break;
        case 'COMPONENT':
          this._entities.push(new Component(node.definition, {
            ...options,
            children: node.children,
            parameters: node.parameters,
          }));
          break;
        case 'ELEMENT':
          this._entities.push(new Element(node.tag, {
            ...options,
            children: node.children,
            parameters: node.parameters,
          }));
          break;
        case 'EXPRESSION':
          this._entities.push(new Expression(node.code, options));
          break;
        case 'TEXT':
          this._entities.push(new Text(node.content, options));
          break;
      }
    }

    return this._entities;
  }
}
