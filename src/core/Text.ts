import { EntityOptions } from '#core';
import Entity from '#core/Entity';

export default class Text extends Entity {
  private readonly _content;
  private readonly _root;

  constructor(content: string, options: Pick<EntityOptions, 'target'>) {
    super(options);

    this._content = content;

    this._root = document.createTextNode(this._content);
  }

  mount() {
    this._target.appendChild(this._root);
  }

  unmount() {
    this._root.remove();
  }
}
