import { AttributeContext, Getter } from '#!';
import { CONTEXT_PROXY_SYMBOL } from '#internal/rendering';
import { Effect, SignalListener } from '#reactivity';
import { toCamelCase } from '#util';
// import { proxifyAttributeContext } from '../helpers.ts';
import { Attribute, EventListener } from '../types.ts';
import { Entity } from './types.ts';

export default abstract class Document implements Entity {
  protected readonly _attributes: AttributeContext;
  protected _booted: boolean;

  constructor() {
    this._attributes = {};

    this._booted = false;
  }

  attr(name: string, value: string | Getter): void {
    if (this._booted)
      throw new Error('Cannot set attributes after document boot.');

    if (Object.hasOwn(this._attributes, name)) {
      const valid = (name == 'class' || name == 'style')
        && !Array.isArray(this._attributes[name])
        && (typeof this._attributes[name] == 'string' && typeof value != 'string'
          || typeof this._attributes[name] != 'string' && typeof value == 'string');

      if (!valid)
        throw new Error('Attribute already set.');

      this._attributes[name] = [
        this._attributes[name] as Attribute,
        {
          type: typeof value == 'string' ? 'PLAIN' : 'BINDING',
          name,
          value
        } as Attribute
      ];
    } else {
      this._attributes[name] = {
        type: typeof value == 'string' ? 'PLAIN' : 'BINDING',
        name,
        value
      } as Attribute;
    }
  }

  event(name: string, value: EventListener): void {
    if (this._booted)
      throw new Error('Cannot set attributes after document boot.');


  }

  // abstract model(key: string, model: AttributeModel): void;

  abstract mount(): void;

  abstract unmount(): void;

  protected abstract boot(): void;
}
