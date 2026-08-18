import type { Getter, ParseDirectiveParameter } from '#!';
import type { ChainLinkOptions, EntityOptions } from '#engine';
import Document from '#engine/Document';
import Entity from '#engine/Entity';
import Environment from '#engine/Environment';
import { Renderer, type ParseDocumentNode } from '#rendering';

export default class ChainLink extends Entity {
  private readonly _anchor: Comment;
  private readonly _environment: Environment;
  private readonly _isPersistent: boolean;
  private readonly _parseNode: ParseDocumentNode;
  private readonly _root: Document;
  private readonly _selectionGetter: Getter<any>;

  constructor(node: ParseDocumentNode, controlParameter: ParseDirectiveParameter, entityOptions: Pick<EntityOptions, 'environment' | 'isPersistent' | 'target'>) {
    super(entityOptions);

    this._parseNode = node;
    this._environment = entityOptions.environment;
    this._isPersistent = entityOptions.isPersistent ?? false;
    this._anchor = document.createComment(`[m-${controlParameter.name}]`);
    this._root = new Renderer([this._parseNode], {
      environment: this._environment,
      target: this._anchor!,
    }).execute()[0] as Document;
    this._selectionGetter = controlParameter.value
      ? this._environment.getter(controlParameter.value!.value)
      : () => true;
  }

  activate(): void {
    if (!this.isMounted)
      throw new Error('Cannot activate unmounted chain link.');

    if (this.isActive)
      return;

    this._isActive = true;

    if (!this._isPersistent)
      this._root.mount();

    this._root.activate();
    this._anchor.remove();
  }

  deactivate(): void {
    if (!this.isMounted)
      throw new Error('Cannot deactivate unmounted chain link.');

    if (!this.isActive)
      return;

    this._root.deactivate();

    if (!this._isPersistent)
      this._root.unmount();

    this._isActive = false;
  }

  evaluate(): boolean {
    return !!this._selectionGetter();
  }

  mount(): void {
    if (this.isMounted)
      throw new Error('Cannot mount already mounted chain link.');

    this._isMounted = true;

    if (this._target instanceof Comment)
      this._target.before(this._anchor);
    else
      this._target.appendChild(this._anchor);

    if (this._isPersistent)
      this._root.mount();
  }

  unmount(): void {
    if (!this.isMounted)
      throw new Error('Cannot unmount already unmounted chain link.');

    this.deactivate();

    if (this._isPersistent)
      this._root.unmount();

    if (this._target instanceof Comment)
      this._anchor!.replaceWith(this._target);
    else
      this._anchor!.remove();

    this._isMounted = false;
  }
}
