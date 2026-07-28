import { EntityOptions } from '#engine';
import type Entity from '#engine/Entity';
import Shell from '#engine/Shell';
import { Renderer } from '#rendering';

export default class FragmentShell extends Shell {
  protected readonly _children: Entity[];
  protected readonly _root: DocumentFragment;

  constructor(options: EntityOptions) {
    super(options);

    this._root = document.createDocumentFragment();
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
  }
}
