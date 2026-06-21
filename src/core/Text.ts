import { EntityOptions } from '#core';
import Entity from '#core/Entity';

export default class Text extends Entity {
  private readonly _content: string;
  private readonly _root: globalThis.Text;

  constructor(content: string, options: Pick<EntityOptions, 'target'>) {
    super(options);

    this._content = content;

    this._root = document.createTextNode(this._content);
  }

  mount(): void {
    this._target.appendChild(this._root);
  }

  unmount(): void {
    this._root.remove();
  }
}
