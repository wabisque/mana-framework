import type { EntityOptions } from '#engine';

export default abstract class Entity {
  protected readonly _target: ParentNode | Comment;

  abstract get active(): boolean;

  abstract get mounted(): boolean;

  constructor(options: Pick<EntityOptions, 'target'>) {
    this._target = options.target;
  }

  abstract activate(): void;

  abstract deactivate(): void;

  abstract mount(): void;

  abstract unmount(): void;
}
