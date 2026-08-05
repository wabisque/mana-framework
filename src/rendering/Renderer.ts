import type { EntityOptions } from '#engine';
import Chain from '#engine/Chain';
import Comment from '#engine/Comment';
import Component from '#engine/Component';
import Element from '#engine/Element';
import type Entity from '#engine/Entity';
import type Environment from '#engine/Environment';
import Expression from '#engine/Expression';
import Text from '#engine/Text';
import { ParseNode } from '#rendering';

export default class Renderer {
  private _chain: Chain | null;
  private _entities?: Entity[];
  private readonly _environment: Environment;
  private readonly _nodes: ParseNode[];
  private readonly _target: ParentNode | globalThis.Comment;

  constructor(nodes: ParseNode[], options: Pick<EntityOptions, 'environment' | 'target'>) {
    this._nodes = nodes;
    this._environment = options.environment;
    this._target = options.target;

    this._chain = null;
  }

  execute(): Entity[] {
    if (this._entities)
      return this._entities;

    this._entities = [];

    const options = {
      environment: this._environment,
      target: this._target,
    };

    for (const node of this._nodes) {
      switch (node.type) {
        case 'COMPONENT':
        case 'ELEMENT':
          if (node.parameters.some(parameter => parameter.type == 'DIRECTIVE' && parameter.name == 'if'))
            this._enchain();
          else if (!node.parameters.some(parameter => parameter.type == 'DIRECTIVE' && parameter.definition.control))
            this._unchain();

          break;
        case 'EXPRESSION':
        case 'TEXT':
          this._unchain();
          break;
      }

      switch (node.type) {
        case 'COMMENT':
          this._entities.push(new Comment(node.content, options));
          break;
        case 'COMPONENT':
          this._entities.push(new Component(node.definition, {
            ...options,
            ...this._chain ? { chain: this._chain } : {},
            children: node.children,
            parameters: node.parameters,
          }));
          break;
        case 'ELEMENT':
          this._entities.push(new Element(node.tag, {
            ...options,
            ...this._chain ? { chain: this._chain } : {},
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

    this._unchain();

    return this._entities;
  }

  private _enchain() {
    if (this._chain && !this._chain.sealed)
      this._chain.seal();

    this._chain = new Chain;
  }

  private _unchain() {
    if (this._chain) {
      if (!this._chain.sealed)
        this._chain.seal();

      this._chain = null;
    }
  }
}
