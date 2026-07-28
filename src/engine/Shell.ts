import { EntityOptions } from '#engine';
import type Entity from '#engine/Entity';
import Environment from '#engine/Environment';

export default abstract class Shell {
  protected abstract readonly _children: Entity[];
  protected readonly _environment: Environment;
  protected abstract readonly _root: Entity | ParentNode;
  protected readonly _target: ParentNode;

  constructor(options: Pick<EntityOptions, 'environment' | 'target'>) {
    this._environment = options.environment;
    this._target = options.target;
  }

  abstract mount(): void;

  abstract unmount(): void;
}
