import type { EntityOptions } from '#engine';

export default abstract class Entity {
  protected _destroyed: boolean;
  protected readonly _target: ParentNode | Comment;

  abstract get mounted(): boolean;

  constructor(options: Pick<EntityOptions, 'target'>) {
    this._target = options.target;
    this._destroyed = false;
  }

  mount(): void {
    if (this._destroyed || this.mounted)
      throw new Error(`${this.constructor.name} cannot be mounted.`);
  }

  unmount(): void {
    if (this._destroyed || !this.mounted)
      throw new Error(`${this.constructor.name} cannot be unmounted.`);

    this._destroyed = true;
  }
}
