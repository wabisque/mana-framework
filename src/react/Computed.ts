import { ComputeGetter } from '#react';
import Effect from '#react/Effect';
import Signal from '#react/Signal';

export default class Computed<TValue> extends Signal {
  private readonly _effect;
  private readonly _getter: ComputeGetter<TValue>;
  private _value!: TValue;

  get value(): TValue {
    this._track();

    return this._value;
  }

  constructor(getter: ComputeGetter<TValue>) {
    super();

    this._getter = getter;
    this._effect = new Effect(() => {
      const value = this._getter(this._value);

      if (this._value !== value) {
        this._value = value;

        this._trigger();
      }
    });
  }
}
