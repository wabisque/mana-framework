import { EntityOptions } from '#core';
import Entity from '#core/Entity';

export default class Comment extends Entity {
  private readonly _content;
  private readonly _root;

  constructor(content: string, options: EntityOptions) {
    super(options);

    this._content = content;

    this._root = document.createComment(this._content);
  }

  mount() {
    this._target.appendChild(this._root);
  }

  unmount() {
    this._target.removeChild(this._root);
  }
}
