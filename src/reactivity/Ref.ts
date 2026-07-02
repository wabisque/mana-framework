import Signal from '#reactivity/Signal';
import { reactive } from '#reactivity/helpers';

export default class Ref<TValue> extends Signal {
  private _value: TValue;

  get value(): TValue {
    this._track();

    return typeof this._value === 'object' && this._value
      ? reactive(this._value)
      : this._value;
  }

  set value(value: TValue) {
    if (value === this._value)
      return;

    this._value = value;

    this._trigger();
  }

  constructor(value: TValue) {
    super();

    this._value = value;
  }
}
