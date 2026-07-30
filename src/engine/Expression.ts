import { Getter } from '#!';
import type { EntityOptions } from '#engine';
import Entity from '#engine/Entity';
import Environment from '#engine/Environment';
import { Effect } from '#reactivity';
import type { CodeExtract } from '#rendering';
import { stringify } from '#util';

export default class Expression extends Entity {
  private readonly _code: CodeExtract;
  private readonly _effect: Effect;
  private readonly _environment: Environment;
  private readonly _getter: Getter<any>;
  private readonly _root: Text;

  get mounted(): boolean {
    return (this._target instanceof Comment ? document : this._target).contains(this._root);
  }

  constructor(code: CodeExtract, options: Pick<EntityOptions, 'environment' | 'target'>) {
    super(options);

    this._code = code;
    this._environment = options.environment;
    this._root = document.createTextNode('');
    this._getter = this._environment.getter(this._code.value);
    this._effect = new Effect(() => this._root.textContent = stringify(this._getter()), true);
  }

  mount(): void {
    this._effect.activate();

    if (this._target instanceof Comment)
      this._target.before(this._root);
    else
      this._target.appendChild(this._root);
  }

  unmount(): void {
    this._effect.deactivate();

    if (this._target instanceof Comment)
      this._root.replaceWith(this._target);
    else
      this._root.remove();
  }
}
