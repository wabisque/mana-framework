import { DocumentAttrs, EntityOptions } from '#engine';
import type Entity from '#engine/Entity';
import Environment from '#engine/Environment';
import { generateDocumentAttrs } from '#internal/document';
import type { ParseNode, ParseParameter } from '#rendering';

export default abstract class Shell {
  protected readonly _attrs: DocumentAttrs;
  protected abstract readonly _entities: Entity[];
  protected readonly _environment: Environment;
  protected readonly _nodes: ParseNode[];
  protected readonly _parameters: ParseParameter[];
  protected readonly _target: ParentNode | Comment;

  get key() {
    return this._attrs.key;
  }

  abstract get mounted(): boolean;

  constructor(options: Pick<EntityOptions, 'children' | 'environment' | 'parameters' | 'target'>) {
    this._environment = options.environment;
    this._nodes = options.children;
    this._parameters = options.parameters;
    this._target = options.target;

    this._attrs = generateDocumentAttrs(this._parameters, this._environment);
  }

  abstract mount(): void;

  abstract unmount(): void;
}
