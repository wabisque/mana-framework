import type { Getter } from '#!';
import type { EntityOptions } from '#engine';
import Entity from '#engine/Entity';
import type Environment from '#engine/Environment';
import { Effect } from '#reactivity';
import type { CodeExtract } from '#rendering';
import { stringify } from '#util';

export default class Expression extends Entity {
  private readonly _code: CodeExtract;
  private readonly _effect: Effect;
  private readonly _environment: Environment;
  private readonly _getter: Getter<any>;
  private _root: Text | null;

  get active(): boolean {
    return this.mounted && !!this._root!.parentElement;
  }

  get mounted(): boolean {
    return !!this._root;
  }

  constructor(code: CodeExtract, options: Pick<EntityOptions, 'environment' | 'target'>) {
    super(options);

    this._code = code;
    this._environment = options.environment;
    this._effect = new Effect(() => this._update(), true);
    this._getter = this._environment.getter(this._code.value);
    this._root = null;
  }

  activate(): void {
    if (!this.mounted)
      throw new Error('Cannot activate unmounted expression.');

    if (this.active)
      return;

    this._effect.activate();

    if (this._target instanceof globalThis.Comment)
      this._target.before(this._root!);
    else
      this._target.appendChild(this._root!);
  }

  deactivate(): void {
    if (!this.mounted)
      throw new Error('Cannot deactivate unmounted expression.');

    if (!this.active)
      return;

    this._effect.deactivate();

    if (this._target instanceof globalThis.Comment)
      this._root!.replaceWith(this._target);
    else
      this._root!.remove();
  }

  mount(): void {
    if (this.mounted)
      throw new Error('Cannot mount already mounted expression.');

    this._root = document.createTextNode('');

    this.activate();
  }

  unmount(): void {
    if (!this.mounted)
      throw new Error('Cannot unmount already unmounted expression.');

    this.deactivate();

    this._root = null;
  }

  private _update(): void {
    if (!this.mounted)
      throw new Error('Cannot update unmounted expression.');

    this._root!.textContent = stringify(this._getter());
  }
}
