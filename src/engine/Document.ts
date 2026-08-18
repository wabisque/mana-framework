import type { EntityOptions } from '#engine';
import Entity from '#engine/Entity';
import type Environment from '#engine/Environment';
import type { ParseParameter } from '#rendering';

export default abstract class Document extends Entity {
  protected readonly _environment: Environment;
  protected readonly _parseParameters: ParseParameter[];

  constructor(options: Pick<EntityOptions, 'environment' | 'parseParameters' | 'target'>) {
    super(options);

    this._environment = options.environment;
    this._parseParameters = options.parseParameters;
  }
}
