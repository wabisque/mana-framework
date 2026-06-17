import { Entity, EntityOptions } from './types.ts';

export default class Text implements Entity {
  private readonly _content: string;
  private readonly _root: globalThis.Text;
  private readonly _target: ParentNode;


  constructor(content: string, options: Pick<EntityOptions, 'target'>) {
    this._content = content;
    this._target = options.target;

    this._root = document.createTextNode(this._content);
  }

  mount(): void {
    this._target.appendChild(this._root);
  }

  unmount(): void {
    this._root.parentElement?.removeChild(this._root);
  }
}
