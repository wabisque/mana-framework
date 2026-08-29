import Signal from '#/Signal';
import { reactive } from '#/reactive';

export default class Ref<TValue> extends Signal<TValue> {
  private valueState;

  get value() {
    this.track();

    return typeof this.valueState == 'object' && this.valueState && !(this.valueState instanceof Signal)
      ? reactive(this.valueState) as TValue : this.valueState;
  }

  set value(value) {
    if (this.valueState === value)
      return;

    this.valueState = value;

    this.trigger();
  }

  constructor(value: TValue) {
    super();

    this.valueState = value;
  }
}
