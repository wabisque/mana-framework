import type { EntityOptions } from '#engine';

export default abstract class Entity {
  protected _isActive: boolean;
  protected _isMounted: boolean;
  protected readonly _target: ParentNode | Comment;

  get isActive(): boolean {
    return this.isMounted && this._isActive;
  }

  get isMounted(): boolean {
    return this._isMounted;
  }

  constructor(options: Pick<EntityOptions, 'target'>) {
    this._target = options.target;
    this._isActive = false;
    this._isMounted = false;
  }

  abstract activate(): void;

  abstract deactivate(): void;

  abstract mount(): void;

  abstract unmount(): void;
}
