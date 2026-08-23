import type { Environment } from '#engine';
import {
  Chain,
  Comment,
  Component,
  Element,
  type Entity,
  Expression,
  Fragment,
  List,
  Text,
  type EntityOptions,
} from '#entity';
import type { ParseDirectiveParameter, ParseDocumentNode, ParseNode } from '#rendering';

export default class Renderer {
  private _chain: Chain | null;
  private readonly _comments: Comment[];
  private _entities?: Entity[];
  private readonly _environment: Environment;
  private readonly _nodes: ParseNode[];
  private readonly _target: ParentNode | globalThis.Comment;

  constructor(nodes: ParseNode[], options: Pick<EntityOptions, 'environment' | 'target'>) {
    this._nodes = nodes;
    this._environment = options.environment;
    this._target = options.target;
    this._comments = [];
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
        case 'COMMENT':
          if (!this._chain?.isHooked || this._chain.isSealed)
            this._append(new Comment(node.content, options));
          else
            this._comments.push(new Comment(node.content, options));

          break;
        case 'COMPONENT':
          if (!this._enchain(node) && !this._enlist(node)) {
            this._append(new Component(node.definition, {
              ...options,
              parseParameters: node.parameters,
            }));
          }

          break;
        case 'ELEMENT':
          if (!this._enchain(node) && !this._enlist(node)) {
            this._append(new Element(node.tag, {
              ...options,
              childParseNodes: node.children,
              parseParameters: node.parameters,
            }));
          }

          break;
        case 'EXPRESSION':
          this._append(new Expression(node.code, options));
          break;
        case 'FRAGMENT':
          if (!this._enchain(node) && !this._enlist(node)) {
            this._append(new Fragment({
              ...options,
              childParseNodes: node.children,
              parseParameters: node.parameters,
            }));
          }

          break;
        case 'TEXT':
          this._append(new Text(node.content, options));
          break;
        default:
          throw new Error(`Unhandled node type: '${(node as ParseNode).type}'.`);
      }
    }

    this._unchain();

    return this._entities;
  }

  private _append(entity: Entity): void {
    this._unchain();
    this._entities!.push(entity);
  }

  private _enchain(node: ParseDocumentNode): boolean {
    const parameter = node.parameters.find(
      parameter => parameter.type == 'DIRECTIVE' && parameter.definition.control == 'SELECTION'
    ) as ParseDirectiveParameter | undefined;

    if (!parameter)
      return false;

    if (!this._chain || this._chain.isSealed) {
      this._chain = new Chain({
        environment: this._environment,
        target: this._target,
      });
    }

    let comment: Comment | undefined;

    while (comment = this._comments.shift())
      this._chain.latch(comment);

    switch (parameter.name) {
      case 'if':
        this._chain.hook(node, parameter);
        break;
      case 'else-if':
        this._chain.latch(node, parameter);
        break;
      case 'else':
        this._chain.seal(node, parameter);
        this._unchain();
        break;
    }

    return true;
  }

  private _enlist(node: ParseDocumentNode): boolean {
    const parameter = node.parameters.find(
      parameter => parameter.type == 'DIRECTIVE' && parameter.definition.control == 'ITERATION'
    ) as ParseDirectiveParameter | undefined;

    if (!parameter)
      return false;

    this._append(new List(node, parameter, {
      environment: this._environment,
      target: this._target,
    }));

    return true;
  }

  private _unchain(): void {
    if (this._chain) {
      if (!this._chain.isSealed)
        this._chain.seal();

      this._entities!.push(this._chain);
    }

    this._entities!.push(...this._comments.splice(0));

    this._chain = null;
  }
}
