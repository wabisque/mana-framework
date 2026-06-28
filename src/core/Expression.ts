import { CodeResult, Getter } from '#!';
import { EntityOptions } from '#core';
import Entity from '#core/Entity';
import type Environment from '#core/Environment';
import { Effect } from '#react';
import { stringify } from '#util';

export default class Expression extends Entity {
  private readonly _code: CodeResult;
  private readonly _effect: Effect;
  private readonly _environment: Environment;
  private readonly _getter: Getter<any>;
  private readonly _root: Text;

  constructor(code: CodeResult, options: Pick<EntityOptions, 'environment' | 'target'>) {
    super(options);

    this._code = code;
    this._environment = options.environment;

    this._root = document.createTextNode('');

    this._getter = this._environment.getter(this._code.code);
    this._effect = new Effect(() => this._root.textContent = stringify(this._getter()), true);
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
