import type { Getter } from '#!';
import type { Environment } from '#engine';
import type { EntityOptions } from '#entity';
import Entity from '#entity/Entity';
import { Effect } from '#reactivity';
import type { CodeExtract } from '#rendering';
import { stringify } from '#util';

export default class Expression extends Entity {
  private readonly _code: CodeExtract;
  private readonly _effect: Effect;
  private readonly _environment: Environment;
  private readonly _expressionGetter: Getter<any>;
  private readonly _root: Text;

  constructor(code: CodeExtract, options: Pick<EntityOptions, 'environment' | 'target'>) {
    super(options);

    this._code = code;
    this._environment = options.environment;
    this._effect = new Effect(() => this._update(), true);
    this._root = document.createTextNode('');
    this._expressionGetter = this._environment.getter(this._code);
  }

  activate(): void {
    if (!this.isMounted)
      throw new Error('Cannot activate unmounted expression.');

    if (this.isActive)
      return;

    this._isActive = true;

    this._effect.activate();

    if (this._target instanceof globalThis.Comment)
      this._target.before(this._root);
    else
      this._target.appendChild(this._root);
  }

  deactivate(): void {
    if (!this.isMounted)
      throw new Error('Cannot deactivate unmounted expression.');

    if (!this.isActive)
      return;

    this._effect.deactivate();

    if (this._target instanceof globalThis.Comment)
      this._root.replaceWith(this._target);
    else
      this._root.remove();

    this._isActive = false;
  }

  mount(): void {
    if (this.isMounted)
      throw new Error('Cannot mount already mounted expression.');

    this._isMounted = true;
  }

  unmount(): void {
    if (!this.isMounted)
      throw new Error('Cannot unmount already unmounted expression.');

    this.deactivate();

    this._isMounted = false;
  }

  private _update(): void {
    if (!this.isMounted)
      throw new Error('Cannot update unmounted expression.');

    this._root.textContent = stringify(this._expressionGetter());
  }
}
