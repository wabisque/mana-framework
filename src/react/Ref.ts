import { REACTIVE_PROXY_TARGET } from '#internal/react';
import { reactive } from '#react/helpers';
import Signal from '#react/Signal';

export default class Ref<TValue> extends Signal {
  private _value!: TValue;

  get value(): TValue {
    this._track();

    return this._value && typeof this._value == 'object' ? reactive(this._value) : this._value;
  }

  set value(value: TValue) {
    value = (value as any)?.[REACTIVE_PROXY_TARGET] ?? value;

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
