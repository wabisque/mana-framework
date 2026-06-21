import { ParseParameter, Renderer } from '#compile';
import { EntityOptions } from '#core';
import Entity from '#core/Entity';
import type Environment from '#core/Environment';

export default class Element extends Entity {
  private readonly _children: Entity[];
  protected readonly _parameters: ParseParameter[];
  protected readonly _environment: Environment;
  private readonly _root: HTMLElement;
  private readonly _tag: string;

  constructor(tag: string, options: EntityOptions) {
    super(options);

    this._tag = tag;
    this._environment = options.environment;
    this._parameters = options.parameters ?? [];

    this._root = document.createElement(tag);
    this._children = options.children?.length
      ? new Renderer(options.children, { ...options, target: this._root }).render()
      : [];
  }

  mount(): void {
    for (const child of this._children)
      child.mount();

    this._target.appendChild(this._root);
  }

  unmount(): void {
    this._root.remove();
  }
}
