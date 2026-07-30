import { EntityOptions } from '#engine';
import type Entity from '#engine/Entity';
import Shell from '#engine/Shell';
import { Renderer } from '#rendering';

export default class FragmentShell extends Shell {
  protected readonly _entities: Entity[];

  get mounted(): boolean {
    return this._entities.every(entity => entity.mounted);
  }

  constructor(options: EntityOptions) {
    super(options);

    this._entities = new Renderer(options.children, {
      environment: this._environment,
      target: this._target,
    }).execute();
  }

  mount(): void {
    this._entities.forEach(entity => entity.mount());
  }

  unmount(): void {
    this._entities.forEach(entity => entity.unmount());
  }
}
