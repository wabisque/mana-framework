import type { Entity } from './types.ts';

export default class Text implements Entity {
  private readonly root: globalThis.Text;

  constructor(value: string) {
    this.root = document.createTextNode(value);
  }

  mount(parent: ParentNode): void {
    parent.appendChild(this.root);
  }

  unmount(): void {
    this.root.parentElement?.removeChild(this.root);
  }
}
