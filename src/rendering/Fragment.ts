import Renderer from './Renderer.ts';
import type { Entity, EntityOptions } from './types.ts';

export default class Fragment implements Entity {
  private readonly children: readonly Entity[];
  private readonly root: DocumentFragment;

  constructor(options: EntityOptions) {
    this.root = document.createDocumentFragment();
    this.children = options.children
      ? new Renderer(options.children, options.context).render()
      : [];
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
