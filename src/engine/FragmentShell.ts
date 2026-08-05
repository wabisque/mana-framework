import { EntityOptions } from '#engine';
import type Entity from '#engine/Entity';
import Shell from '#engine/Shell';
import { Renderer } from '#rendering';

export default class FragmentShell extends Shell {
  private _activated: boolean;
  private _booted: boolean;

  get activated(): boolean {
    return this._activated;
  }

  constructor(options: EntityOptions) {
    super(options);

    this._activated = false;
    this._booted = false;
  }

  activate(): void {
    if (this.activated)
      return;

    if (!this._booted) {
      this._entities.push(
        ...new Renderer(this._children, {
          environment: this._environment,
          target: this._target,
        }).execute(),
      );

      this._booted = true;
    }

    for (const entity of this._entities)
      entity.mount();

    this._activated = true;
  }

  deactivate(): void {
    if (!this.activated)
      return;

    for (const entity of this._entities)
      entity.unmount();

    this._activated = false;
  }
}
