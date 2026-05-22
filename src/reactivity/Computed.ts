import { SignalGetter } from '#!';
import Effect from './Effect.ts';
import Signal from './Signal.ts';

export default class Computed<TValue> extends Signal {
  private readonly effect: Effect;
  private iValue!: TValue;

  constructor(getter: SignalGetter<TValue>) {
    super();

    this.effect = new Effect(() => {
      const value = getter();

      if (this.iValue !== value) {
        this.iValue = value;

        this.trigger();
      }
    });
  }

  get value(): TValue {
    this.track();

    return this.iValue;
  }
}
