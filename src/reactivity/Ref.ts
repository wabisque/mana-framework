import Signal from './Signal.ts';

export default class Ref<TValue> extends Signal {
  private iValue: TValue;

  constructor(value: TValue) {
    super();

    this.iValue = value;
  }

  get value(): TValue {
    this.track();

    return this.iValue;
  }

  set value(value: TValue) {
    if (this.iValue !== value) {
      this.iValue = value;

      this.trigger();
    }
  }
}
