import { EntityOptions } from '#core';
import Entity from '#core/Entity';
import { Effect } from '#react';
import { stringify } from '#util';

export default class Expression extends Entity {
  private readonly _code;
  private readonly _effect;
  private readonly _environment;
  private readonly _getter;
  private readonly _root;

  constructor(code: string, options: Pick<EntityOptions, 'environment' | 'target'>) {
    super(options);

    this._code = code;
    this._environment = options.environment;

    this._root = document.createTextNode('');

    this._getter = this._environment.resolveGetter(this._code);
    this._effect = new Effect(() => this._root.textContent = stringify(this._getter()), true);
  }

  mount() {
    this._effect.engage();
    this._target.appendChild(this._root);
  }

  unmount() {
    this._effect.disengage();
    this._root.remove();
  }
}
