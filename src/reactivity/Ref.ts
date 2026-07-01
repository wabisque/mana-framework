import Signal from '#reactivity/Signal';

export default class Ref<TValue> extends Signal {
  private _value: TValue;

  get value(): TValue {
    this.track();

    return this._value;
  }

  set value(value: TValue) {
    if (value === this._value)
      return;

    this._value = value;

    this.trigger();
  }

  constructor(value: TValue) {
    super();

    this._value = value;
  }
}
