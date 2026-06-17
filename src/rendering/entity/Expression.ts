import { Getter } from '#!';
import { type Environment } from '#core';
import { Effect } from '#reactivity';
import { stringify } from '#util';
import { Entity, EntityOptions } from './types.ts';

export default class Expression implements Entity {
  private readonly _effect: Effect;
  private readonly _environment: Environment;
  private readonly _getter: Getter;
  private readonly _root: Text;
  private readonly _target: ParentNode;

  constructor(value: string, options: Pick<EntityOptions, 'environment' | 'target'>) {
    this._environment = options.environment;
    this._target = options.target;

    this._root = document.createTextNode(value);

    this._getter = new Function(`with (this) return () => (${value});`).apply(this._environment.context);
    this._effect = new Effect(() => this._root.textContent = stringify(this._getter()));
  }

  mount(): void {
    this._effect.engage();
    this._target.appendChild(this._root);
  }

  unmount(): void {
    this._effect.disengage();
    this._root.remove();
  }
}
