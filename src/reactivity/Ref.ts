import Signal from './Signal.ts';

export default class Ref<TValue> extends Signal<TValue> {
  protected state: TValue;

  constructor(value: TValue) {
    super();

    this.state = value;
  }

  get value(): TValue {
    this.track();

    return this.state;
  }

  set value(value: TValue) {
    if (this.state !== value) {
      this.state = value;

      this.trigger();
    }
  }
}
