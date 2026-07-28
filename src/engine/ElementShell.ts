import type { EntityOptions } from '#engine';
import Entity from '#engine/Entity';
import Shell from '#engine/Shell';
import { Renderer } from '#rendering';

export default class ElementShell extends Shell {
  protected readonly _children: Entity[];
  protected readonly _root: Element;

  private readonly _tag: string;

  constructor(tag: string, options: EntityOptions) {
    super(options);

    this._tag = tag;
    this._root = document.createElement(this._tag);
    this._children = new Renderer(options.children, {
      environment: this._environment,
      target: this._root,
    }).execute();
  }

  mount(): void {
    for (const child of this._children)
      child.mount();

    this._target.appendChild(this._root);
  }

  unmount(): void {
    for (const child of this._children)
      child.unmount();

    this._root.remove();
  }
}
