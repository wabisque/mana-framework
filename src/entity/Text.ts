import type { EntityOptions } from '#entity';
import Entity from '#entity/Entity';

export default class Text extends Entity {
  private readonly _content: string;
  private readonly _root: globalThis.Text;

  constructor(content: string, options: Pick<EntityOptions, 'target'>) {
    super(options);

    this._content = content;
    this._root = document.createTextNode(this._content);
  }

  activate(): void {
    if (!this.isMounted)
      throw new Error('Cannot activate unmounted text.');

    if (this.isActive)
      return;

    this._isActive = true;

    if (this._target instanceof globalThis.Comment)
      this._target.before(this._root);
    else
      this._target.appendChild(this._root);
  }

  deactivate(): void {
    if (!this.isMounted)
      throw new Error('Cannot deactivate unmounted text.');

    if (!this.isActive)
      return;

    if (this._target instanceof globalThis.Comment)
      this._root.replaceWith(this._target);
    else
      this._root.remove();

    this._isActive = false;
  }

  mount(): void {
    if (this.isMounted)
      throw new Error('Cannot mount already mounted text.');

    this._isMounted = true;
  }

  unmount(): void {
    if (!this.isMounted)
      throw new Error('Cannot unmount already unmounted text.');

    this.deactivate();

    this._isMounted = false;
  }
}
