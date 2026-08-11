import { EntityOptions } from '#!';
import Entity from '#engine/Entity';

export default class Comment extends Entity {
  private readonly _content: string;
  private _root: globalThis.Comment | null;

  get active(): boolean {
    return this.mounted && !!this._root!.parentNode;
  }

  get mounted(): boolean {
    return !!this._root;
  }

  constructor(content: string, options: Pick<EntityOptions, 'target'>) {
    super(options);

    this._content = content;
    this._root = null;
  }

  activate(): void {
    if (!this.mounted)
      throw new Error('Cannot activate unmounted comment.');

    if (this.active)
      return;

    if (this._target instanceof globalThis.Comment)
      this._target.before(this._root!);
    else
      this._target.appendChild(this._root!);
  }

  deactivate(): void {
    if (!this.mounted)
      throw new Error('Cannot deactivate unmounted comment.');

    if (!this.active)
      return;

    if (this._target instanceof globalThis.Comment)
      this._root!.replaceWith(this._target);
    else
      this._root!.remove();
  }

  mount(): void {
    if (this.mounted)
      throw new Error('Cannot mount already mounted comment.');

    this._root = document.createComment(this._content);

    this.activate();
  }

  unmount(): void {
    if (!this.mounted)
      throw new Error('Cannot unmount already unmounted comment.');

    this.deactivate();

    this._root = null;
  }
}
