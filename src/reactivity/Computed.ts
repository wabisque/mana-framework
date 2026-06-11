import Effect from './Effect.ts';
import Signal from './Signal.ts';
import type { SignalGetter } from './types.ts';

export default class Computed<TValue> extends Signal<TValue> {
  protected state!: TValue;

  get value(): TValue {
    this.track();

    return this.state;
  }

  constructor(getter: SignalGetter<TValue>) {
    super();

    new Effect(() => {
      const value = getter();

      if (this.state !== value) {
        this.state = value;

        this.trigger();
      }
    });
  }
}
