import Signal from '#react/Signal';
import { reactive } from './helpers';

export default class Ref<TValue> extends Signal {
  private _value!: TValue;

  get value() {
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
