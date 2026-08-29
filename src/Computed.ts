import type { ComputeGetter, ComputeOptions } from '#!';
import Effect from '#/Effect';
import Signal from '#/Signal';

export default class Computed<TValue> extends Signal<TValue> {
  private readonly effect;
  private readonly valueGetter;
  private readonly valueSetter;

  private valueState;

  get value() {
    this.track();

    return this.valueState;
  }

  set value(value: TValue) {
    if (!this.valueSetter)
      throw new Error('Cannot set read-only computed value.');

    this.valueSetter(value);
  }

  constructor(compute: ComputeGetter<TValue>);
  constructor(options: ComputeOptions<TValue>);
  constructor(computeOrOptions: ComputeGetter<TValue> | ComputeOptions<TValue>) {
    super();

    if (typeof computeOrOptions == 'function') {
      this.valueGetter = computeOrOptions;
      this.valueSetter = null;
    } else {
      this.valueGetter = computeOrOptions.get;
      this.valueSetter = computeOrOptions.set ?? null;
    }

    this.valueState = this.valueGetter();

    this.effect = new Effect(() => {
      const value = this.valueGetter(this.valueState);

      if (value !== this.valueState) {
        this.valueState = value;

        this.trigger();
      }
    });

    this.effect.activate();
  }
}
