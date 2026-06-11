import Renderer from './Renderer.ts';
import type { ComponentRegistry, Entity, EntityOptions, EntityProxiedContext } from './types.ts';

export default class Fragment implements Entity {
  private readonly children: readonly Entity[];
  private readonly context: EntityProxiedContext;
  private readonly registry: ComponentRegistry;
  private readonly root: DocumentFragment;

  constructor(options: Pick<EntityOptions, 'children' | 'context' | 'registry'>) {
    this.context = options.context;
    this.registry = options.registry;

    this.root = document.createDocumentFragment();
    this.children = options.children
      ? new Renderer(options.children, options).render()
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
  }
}
