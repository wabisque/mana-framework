import { reactive } from './helpers.ts';
import Signal from './Signal.ts';

export default class Ref<TValue> extends Signal<TValue> {
  protected _value: TValue;

  constructor(value: TValue) {
    super();

    this._value = value;
  }

  get value(): TValue {
    this.track();

    return this._value;
  }

  set value(value: TValue) {
    if (this._value !== value) {
      this._value = typeof value == 'object' && value ? reactive(value) : value;

      this.trigger();
    }
  }
}
