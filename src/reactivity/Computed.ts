import type { Getter } from '#!';
import Effect from './Effect.ts';
import Signal from './Signal.ts';

export default class Computed<TValue = any> extends Signal {
  private state!: TValue;

  constructor(getter: Getter<TValue>) {
    super();

    new Effect(() => {
      const value = getter();

      if (this.state !== value) {
        this.state = value;

        this.trigger();
      }
    });
  }

  get value(): TValue {
    this.track();

    return this.state;
  }
}
