import type { Setter } from '#!';
import type { ComputeGetter, ComputeOptions } from '#reactivity';
import Effect from '#reactivity/Effect';
import Signal from '#reactivity/Signal';

export default class Computed<TValue> extends Signal<TValue> {
  private readonly _effect: Effect;
  private readonly _valueGetter: ComputeGetter<TValue>;
  private readonly _valueSetter: Setter<TValue> | null;

  private _value!: TValue;

  get value(): TValue {
    this._track();

    return this._value;
  }

  set value(value: TValue) {
    if (!this._valueSetter)
      throw new Error('Cannot set read-only computed value.');

    this._valueSetter(value);
  }

  constructor(compute: ComputeGetter<TValue>)
  constructor(options: ComputeOptions<TValue>);
  constructor(computeOrOptions: ComputeGetter<TValue> | ComputeOptions<TValue>) {
    super();

    if (typeof computeOrOptions == 'function') {
      this._valueGetter = computeOrOptions;
      this._valueSetter = null;
    } else {
      this._valueGetter = computeOrOptions.get;
      this._valueSetter = computeOrOptions.set;
    }

    this._effect = new Effect(() => {
      const value = this._valueGetter(this._value);

      if (value !== this._value) {
        this._value = value;

        this._trigger();
      }
    }, true);

    this._effect.activate();
  }
}
