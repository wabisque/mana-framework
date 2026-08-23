import type { EntityOptions } from '#entity';
import Artefact from '#entity/Artefact';
import type Entity from '#entity/Entity';
import { Renderer, type ParseNode } from '#rendering';

export default class Fragment extends Artefact {
  private readonly _childParseNodes: ParseNode[];
  private readonly _children: Entity[];

  constructor(options: Pick<EntityOptions, 'childParseNodes' | 'environment' | 'parseParameters' | 'target'>) {
    super(options);

    this._childParseNodes = options.childParseNodes;
    this._children = new Renderer(this._childParseNodes, {
      environment: this._environment,
      target: this._target,
    }).execute();
  }

  activate(): void {
    if (!this.isMounted)
      throw new Error('Cannot activate unmounted fragment.');

    if (this.isActive)
      return;

    this._isActive = true;

    for (const child of this._children)
      child.activate();
  }

  deactivate(): void {
    if (!this.isMounted)
      throw new Error('Cannot deactivate unmounted fragment.');

    if (!this.isActive)
      return;

    for (const child of this._children)
      child.deactivate();

    this._isActive = false;
  }

  mount(): void {
    if (this.isMounted)
      throw new Error('Cannot mount already mounted fragment.');

    this._isMounted = true;

    for (const child of this._children)
      child.mount();
  }

  unmount(): void {
    if (!this.isMounted)
      throw new Error('Cannot unmount already unmounted fragment.');

    this.deactivate();

    for (const child of this._children)
      child.unmount();

    this._isMounted = false;
  }
}
