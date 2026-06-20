import { Renderer } from '#compile';
import { EntityOptions } from '#core';
import Document from '#core/Document';

export default class Element extends Document {
  private readonly _children;
  private readonly _root;
  private readonly _tag;

  constructor(tag: string, options: EntityOptions) {
    super(options);

    this._tag = tag;
    this._root = document.createElement(tag);
    this._children = options.children?.length
      ? new Renderer(options.children, { ...options, target: this._root }).render()
      : [];
  }

  mount() {
    for (const child of this._children)
      child.mount();

    this._target.appendChild(this._root);
  }

  unmount() {
    this._root.remove();
  }
}
