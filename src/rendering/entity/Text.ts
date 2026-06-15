import { Entity, EntityOptions } from './types.ts';

export default class Text implements Entity {
  private readonly content: string;
  private readonly root: globalThis.Text;
  private readonly target: ParentNode;


  constructor(content: string, options: Pick<EntityOptions, 'target'>) {
    this.content = content;
    this.target = options.target;

    this.root = document.createTextNode(this.content);
  }

  mount(): void {
    this.target.appendChild(this.root);
  }

  unmount(): void {
    this.root.parentElement?.removeChild(this.root);
  }
}
