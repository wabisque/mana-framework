import { EntityOptions } from '#!';
import Entity from '#engine/Entity';

export default class Comment extends Entity {
  private readonly _content: string;
  private _root: globalThis.Comment | null;

  get mounted(): boolean {
    return !!this._root?.parentNode;
  }

  constructor(content: string, options: Pick<EntityOptions, 'target'>) {
    super(options);

    this._content = content;
    this._root = null;
  }

  override mount(): void {
    super.mount();

    this._root = document.createComment(this._content);

    if (this._target instanceof globalThis.Comment)
      this._target.before(this._root);
    else
      this._target.appendChild(this._root);
  }

  override unmount(): void {
    super.unmount();

    if (this._target instanceof globalThis.Comment)
      this._root!.replaceWith(this._target);
    else
      this._root!.remove();

    this._root = null;
  }
}
