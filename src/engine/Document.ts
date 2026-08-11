import type { DocumentAttrs, EntityOptions } from '#engine';
import Entity from '#engine/Entity';
import type Environment from '#engine/Environment';
import { generateDocumentAttrs } from '#internal/document';
import type { ParseParameter } from '#rendering';

export default abstract class Document extends Entity {
  protected readonly _attrs: DocumentAttrs;
  protected readonly _environment: Environment;
  protected readonly _parameters: ParseParameter[];

  get key(): any {
    return this._attrs.key;
  }

  constructor(options: Pick<EntityOptions, 'environment' | 'parameters' | 'target'>) {
    super(options);

    this._environment = options.environment;
    this._parameters = options.parameters;
    this._attrs = generateDocumentAttrs(this._parameters, this._environment);
  }
}
