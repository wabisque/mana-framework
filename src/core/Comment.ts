import { EntityOptions } from '#core';
import Entity from '#core/Entity';

export default class Comment extends Entity {
  private readonly _content: string;
  private readonly _root: globalThis.Comment;

  constructor(content: string, options: Pick<EntityOptions, 'target'>) {
    super(options);

    this._content = content;

    this._root = document.createComment(this._content);
  }

  mount(): void {
    this._target.appendChild(this._root);
  }

  unmount(): void {
    this._target.removeChild(this._root);
  }
}
