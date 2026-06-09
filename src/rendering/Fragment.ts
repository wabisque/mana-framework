import type { Entity } from './types.ts';

export default class Fragment implements Entity {
  private readonly children: readonly Entity[];
  private readonly root: DocumentFragment;

  constructor(children: Entity[]) {
    this.children = children;

    this.root = document.createDocumentFragment();
  }

  mount(parent: ParentNode): void {
    for (const child of this.children)
      child.mount(this.root);

    parent.appendChild(this.root);
  }

  unmount(): void {
    for (const child of this.children)
      child.unmount();

    this.root.parentElement?.removeChild(this.root);
  }
}
