import { type Environment } from '#core';
import Renderer from '../Renderer.ts';
import { Entity, EntityOptions } from './types.ts';

export default class Fragment implements Entity {
  private readonly children: readonly Entity[];
  private readonly environment: Environment;
  private readonly root: DocumentFragment;
  private readonly target: ParentNode;

  constructor(options: Pick<EntityOptions, 'children' | 'environment' | 'target'>) {
    this.environment = options.environment;
    this.target = options.target;

    this.root = document.createDocumentFragment();
    this.children = options.children
      ? new Renderer(options.children, options).render()
      : [];
  }

  mount(): void {
    for (const child of this.children)
      child.mount();

    this.target.appendChild(this.root);
  }

  unmount(): void {
    for (const child of this.children)
      child.unmount();
  }
}
