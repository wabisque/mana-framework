import Computed from "#reactivity/Computed";

// A computed value that can be written too (F14): reading it derives it, as any computed value does, and
// writing it calls its setter, which writes what it's derived from. `computed({ get, set })` makes one,
// and so does useModel(), for a model prop. A template can assign it, as it does a ref.
export default class WritableComputed<TValue> extends Computed<TValue> {
  private readonly setter;

  override get value(): TValue {
    return super.value;
  }

  override set value(next: TValue) {
    this.setter(next);
  }

  constructor(getter: () => TValue, setter: (value: TValue) => void) {
    super(getter);

    this.setter = setter;
  }
}
