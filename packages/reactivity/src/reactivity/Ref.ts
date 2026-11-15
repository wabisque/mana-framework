import { toReactive } from "#internal/reactive";
import Signal from "#reactivity/Signal";

// A signal whose plain-object values are made reactive, as Vue's `ref` does: `ref({ a: 1 }).value.a`
// is tracked too.
export default class Ref<TValue> extends Signal<TValue> {
  override get value() {
    return super.value;
  }

  override set value(value: TValue) {
    super.value = toReactive(value);
  }

  constructor(value: TValue) {
    super(toReactive(value));
  }
}
