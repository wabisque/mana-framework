import { Renderer } from '#compile';
import { EntityOptions } from '#core';
import Entity from '#core/Entity';

export default class Fragment extends Entity {
  private readonly _children;
  private readonly _root;

  constructor(options: Pick<EntityOptions, 'children' | 'environment' | 'target'>) {
    super(options);

    this._root = document.createDocumentFragment();
    this._children = options.children?.length ? new Renderer(options.children, {
      ...options,
      target: this._root,
    }).render() : [];
  }

  mount() {
    for (const child of this._children)
      child.mount();

    this._target.appendChild(this._root);
  }

  unmount() {
    for (const child of this._children)
      child.unmount();
  }
}
