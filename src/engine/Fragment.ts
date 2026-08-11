import type { EntityOptions } from '#engine';
import Document from '#engine/Document';
import type Entity from '#engine/Entity';
import type Environment from '#engine/Environment';
import { Renderer, type ParseNode } from '#rendering';

export default class Fragment extends Document {
  private readonly _children: ParseNode[];
  private readonly _entities: Entity[];
  private _active: boolean;
  private _mounted: boolean;

  get active(): boolean {
    return this.mounted && this._active;
  }

  get mounted(): boolean {
    return this._mounted;
  }

  constructor(options: Pick<EntityOptions, 'children' | 'environment' | 'parameters' | 'target'>) {
    super(options);

    this._children = options.children;
    this._entities = [];
    this._active = false;
    this._mounted = false;
  }

  activate(): void {
    if (!this.mounted)
      throw new Error('Cannot activate unmounted fragment.');

    if (this.active)
      return;

    for (const entity of this._entities)
      entity.activate();

    this._active = true;
  }

  deactivate(): void {
    if (!this.mounted)
      throw new Error('Cannot deactivate unmounted fragment.');

    if (!this.active)
      return;

    for (const entity of this._entities)
      entity.deactivate();

    this._active = false;
  }

  mount(): void {
    if (this.mounted)
      throw new Error('Cannot mount already mounted fragment.');

    const entities = new Renderer(this._children, {
      environment: this._environment,
      target: this._target,
    }).execute();

    for (const entity of entities) {
      this._entities.push(entity);
      entity.mount();
    }

    this._mounted = true;

    this.activate();
  }

  unmount(): void {
    if (!this.mounted)
      throw new Error('Cannot unmount already unmounted fragment.');

    this.deactivate();

    let entity: Entity | undefined;

    while (entity = this._entities.shift())
      entity.unmount();

    this._mounted = false;
  }
}
