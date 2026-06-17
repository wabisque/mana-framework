import { REACTIVE_PROXY_DISPOSE } from '#internal/react';
import Signal from '#react/Signal';
import { reactive } from './helpers';

export default class Ref<TValue> extends Signal {
  private _value!: TValue;

  get value() {
    this._track();

    return this._value;
  }

  set value(value: TValue) {
    value = value && typeof value == 'object' ? reactive(value) : value;

    if (this._value !== value) {
      this._value = value;

      this._trigger();
    } else if (value && typeof value == 'object')
      (value as any)[REACTIVE_PROXY_DISPOSE]();
  }

  constructor(value: TValue) {
    super();

    this.value = value;
  }
}
