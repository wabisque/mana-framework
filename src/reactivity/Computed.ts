import { Setter } from '#!';
import { ComputedGetter, ComputedOptions } from '#reactivity';
import Effect from '#reactivity/Effect';
import Signal from '#reactivity/Signal';

export default class Computed<TValue> extends Signal {
  private readonly _effect: Effect;
  private readonly _getter: ComputedGetter<TValue>;
  private readonly _setter: Setter<TValue> | null;

  private _value!: TValue;

  get value(): TValue {
    this._track();

    return this._value;
  }

  set value(value: TValue) {
    this._setter?.(value);
  }

  constructor(compute: ComputedGetter<TValue>)
  constructor(options: ComputedOptions<TValue>);
  constructor(computeOrOptions: ComputedGetter<TValue> | ComputedOptions<TValue>) {
    super();

    if (typeof computeOrOptions === 'function') {
      this._getter = computeOrOptions;
      this._setter = null;
    } else {
      this._getter = computeOrOptions.get;
      this._setter = computeOrOptions.set;
    }

    this._effect = new Effect(() => {
      const value = this._getter(this._value);

      if (value !== this._value) {
        this._value = value;

        this._trigger();
      }
    });
  }
}
