import type { Getter } from '#!';
import type { EntityOptions } from '#engine';
import Document from '#engine/Document';
import Environment from '#engine/Environment';
import { Renderer, type ParseDocumentNode } from '#rendering';

export default class ChainLink {
  private _anchor: Comment | null;
  private readonly _environment: Environment;
  private readonly _getter: Getter<any>;
  private readonly _node: ParseDocumentNode;
  private _root: Document | null;
  private readonly _target: ParentNode | Comment;
  private readonly _type: string;

  constructor(type: string, node: ParseDocumentNode, getter: Getter<any>, options: Pick<EntityOptions, 'environment' | 'target'>) {
    this._type = type;
    this._node = node;
    this._getter = getter;
    this._environment = options.environment;
    this._target = options.target;
    this._anchor = null;
    this._root = null;
  }

  get active(): boolean {
    return !!this._root?.active;
  }

  get mounted(): boolean {
    return !!this._anchor;
  }

  activate(): void {
    if (!this.mounted)
      throw new Error('Cannot activate unmounted chain link.');

    if (this.active)
      return;

    this._root = new Renderer([this._node], {
      environment: this._environment,
      target: this._anchor!,
    }).execute()[0] as Document;

    this._root.mount();
    this._anchor!.remove();
  }

  deactivate(): void {
    if (!this.mounted)
      throw new Error('Cannot deactivate unmounted chain link.');

    if (!this.active)
      return;

    this._root!.unmount();

    this._root = null;
  }

  evaluate(): boolean {
    return !!this._getter();
  }

  mount(): void {
    if (this.mounted)
      throw new Error('Cannot mount already mounted chain link.');

    this._anchor = document.createComment(`[m-${this._type}]`);

    if (this._target instanceof Comment)
      this._target.before(this._anchor);
    else
      this._target.appendChild(this._anchor);
  }

  unmount(): void {
    if (!this.mounted)
      throw new Error('Cannot unmount already unmounted chain link.');

    this.deactivate();

    if (this._target instanceof Comment)
      this._anchor!.replaceWith(this._target);
    else
      this._anchor!.remove();

    this._anchor = null;
  }
}
