import type { ComponentBindings } from "#!";
import { GLOBALS } from "#internal/evaluation";
import { isRef } from "#internal/reactivity";
import type { ScriptIdentifier } from "#parser";
import { Signal } from "#reactivity";

// Where a template's names are looked up: local names first (a template function's parameters, an
// event handler's `$event`, later m-for's item), then the component's bindings, then a few safe globals.
export default class Environment {
  private readonly bindings;
  private readonly locals;
  private readonly parent;

  constructor(bindings: ComponentBindings, locals = new Map<string, unknown>(), parent: Environment | null = null) {
    this.bindings = bindings;
    this.locals = locals;
    this.parent = parent;
  }

  // An inner environment: its names shadow this one's, and everything else is looked up here.
  extend(locals: Map<string, unknown>) {
    return new Environment(this.bindings, locals, this);
  }

  // A ref among the component's bindings unwraps to its value, as in Vue, so `submitting` reads
  // `submitting.value`. Local names are plain values and never unwrap. Reading inside an effect tracks
  // it like any other read. A name nobody defines is undefined, with a warning.
  read(identifier: ScriptIdentifier): unknown {
    const { name } = identifier;

    if(this.locals.has(name))
      return this.locals.get(name);

    if(this.parent)
      return this.parent.read(identifier);

    if(Object.hasOwn(this.bindings, name)) {
      const value = this.bindings[name];

      return isRef(value) ? value.value : value;
    }

    if(Object.hasOwn(GLOBALS, name))
      return GLOBALS[name];

    console.warn(`[mana] "${name}" isn't defined by setup() (at ${identifier.start}).`);

    return undefined;
  }

  // `name = value`. A local name is simply replaced. A binding must be a ref, which is written through
  // `.value` (as in Vue). Anything else setup() returned can't be replaced, since nothing would notice;
  // a computed value is read-only.
  assign(identifier: ScriptIdentifier, value: unknown) {
    const { name, start } = identifier;

    if(this.locals.has(name)) {
      this.locals.set(name, value);

      return;
    }

    if(this.parent) {
      this.parent.assign(identifier, value);

      return;
    }

    if(!Object.hasOwn(this.bindings, name))
      throw new ReferenceError(`"${name}" isn't defined by setup() (at ${start}).`);

    const binding = this.bindings[name];

    if(!(binding instanceof Signal))
      throw new TypeError(`Can't assign to "${name}": only a ref from setup() can be assigned (at ${start}).`);

    binding.value = value;
  }
}
