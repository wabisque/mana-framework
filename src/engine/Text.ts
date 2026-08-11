import { EntityOptions } from '#engine';
import Entity from '#engine/Entity';

export default class Text extends Entity {
  private readonly _content: string;
  private _root: globalThis.Text | null;

  get active(): boolean {
    return this.mounted && !!this._root!.parentElement;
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
      throw new Error('Cannot activate unmounted text.');

    if (this.active)
      return;

    if (this._target instanceof globalThis.Comment)
      this._target.before(this._root!);
    else
      this._target.appendChild(this._root!);
  }

  deactivate(): void {
    if (!this.mounted)
      throw new Error('Cannot deactivate unmounted text.');

    if (!this.active)
      return;

    if (this._target instanceof globalThis.Comment)
      this._root!.replaceWith(this._target);
    else
      this._root!.remove();
  }

  mount(): void {
    if (this.mounted)
      throw new Error('Cannot mount already mounted text.');

    this._root = document.createTextNode(this._content);

    this.activate();
  }

  unmount(): void {
    if (!this.mounted)
      throw new Error('Cannot unmount already unmounted text.');

    this.deactivate();

    this._root = null;
  }
}
