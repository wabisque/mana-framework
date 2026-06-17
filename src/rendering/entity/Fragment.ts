import { type Environment } from '#core';
import Renderer from '../Renderer.ts';
import { Entity, EntityOptions } from './types.ts';

export default class Fragment implements Entity {
  private readonly _children: readonly Entity[];
  private readonly _environment: Environment;
  private readonly _root: DocumentFragment;
  private readonly _target: ParentNode;

  constructor(options: Pick<EntityOptions, 'children' | 'environment' | 'target'>) {
    this._environment = options.environment;
    this._target = options.target;

    this._root = document.createDocumentFragment();
    this._children = options.children
      ? new Renderer(options.children, options).render()
      : [];
  }

  mount(): void {
    for (const child of this._children)
      child.mount();

    this._target.appendChild(this._root);
  }

  unmount(): void {
    for (const child of this._children)
      child.unmount();
  }
}
