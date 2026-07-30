import type { EntityOptions } from '#engine';
import Entity from '#engine/Entity';

export default class Text extends Entity {
  private readonly _content: string;
  private readonly _root: globalThis.Text;

  get mounted(): boolean {
    return (this._target instanceof Comment ? document : this._target).contains(this._root);
  }

  constructor(content: string, options: Pick<EntityOptions, 'target'>) {
    super(options);

    this._content = content;
    this._root = document.createTextNode(this._content);
  }

  mount(): void {
    if (this._target instanceof Comment)
      this._target.before(this._root);
    else
      this._target.appendChild(this._root);
  }

  unmount(): void {
    if (this._target instanceof Comment)
      this._root.replaceWith(this._target);
    else
      this._root.remove();
  }
}
