import { Getter } from '#!';
import Effect from './Effect.ts';
import Signal from './Signal.ts';

export default class Computed<TValue> extends Signal<TValue> {
  protected _value!: TValue;

  get value(): TValue {
    this.track();

    return this._value;
  }

  constructor(getter: Getter<TValue>) {
    super();

    new Effect(() => {
      const value = getter();

      if (this._value !== value) {
        this._value = value;

        this.trigger();
      }
    });
  }
}
