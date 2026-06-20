import { EntityOptions } from '#core';
import Entity from '#core/Entity';

export default abstract class Document extends Entity {
  protected readonly _parameters;
  protected readonly _environment;

  constructor(options: Pick<EntityOptions, 'environment' | 'parameters' | 'target'>) {
    super(options);

    this._environment = options.environment;
    this._parameters = options.parameters ?? [];
  }
}
