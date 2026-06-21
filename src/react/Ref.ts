import { reactive } from '#react/helpers';
import Signal from '#react/Signal';

export default class Ref<TValue> extends Signal {
  private _value!: TValue;

  get value(): TValue {
    this._track();

    return this._value && typeof this._value == 'object' ? reactive(this._value) : this._value;
  }

  set value(value: TValue) {
    if (this._value !== value) {
      this._value = value;

      this._trigger();
    }
  }

  constructor(value: TValue) {
    super();

    this.value = value;
  }
}
