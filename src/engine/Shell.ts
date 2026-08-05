import { DocumentAttrs, EntityOptions } from '#engine';
import type Entity from '#engine/Entity';
import Environment from '#engine/Environment';
import { generateDocumentAttrs } from '#internal/document';
import type { ParseNode, ParseParameter } from '#rendering';

export default abstract class Shell {
  protected readonly _attrs: DocumentAttrs;
  protected readonly _children: ParseNode[];
  protected readonly _entities: Entity[];
  protected readonly _environment: Environment;
  protected readonly _parameters: ParseParameter[];
  protected readonly _target: ParentNode | Comment;

  abstract get activated(): boolean;

  get key() {
    return this._attrs.key;
  }

  constructor(options: Pick<EntityOptions, 'children' | 'environment' | 'parameters' | 'target'>) {
    this._environment = options.environment;
    this._children = options.children;
    this._parameters = options.parameters;
    this._target = options.target;
    this._attrs = generateDocumentAttrs(this._parameters, this._environment);
    this._entities = [];
  }

  abstract activate(): void;

  abstract deactivate(): void;
}
