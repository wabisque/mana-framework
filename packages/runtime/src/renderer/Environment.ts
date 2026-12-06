import type { ScriptIdentifier } from "@mana-js/parser";
import { Signal, WritableComputed } from "@mana-js/reactivity";
import { isRef } from "@mana-js/reactivity/internal/reactivity";
import { DEVELOPMENT } from "@mana-js/shared/mode";
import type { ComponentBindings } from "#core";
import { GLOBALS } from "#internal/evaluation";
import type { DerivedLocals, EnvironmentOptions } from "#renderer";

// Where a template's names are looked up: local names first (a template function's parameters, an
// event handler's `$event`, later m-for's item), then setup()'s bindings, then the component's props,
// then a few safe globals.
export default class Environment {
  private readonly bindings;
  private readonly constants;
  private readonly derived;
  private readonly locals;
  private readonly parent: Environment | null;
  private readonly props;

  constructor(bindings: ComponentBindings, options: EnvironmentOptions = {}) {
    this.bindings = bindings;
    this.constants = new Set<string>();
    this.derived = options.derived ?? null;
    this.locals = options.locals ?? new Map<string, unknown>();
    this.parent = options.parent ?? null;
    this.props = options.props ?? {};
  }

  // `let` and `const`: a new local name here. Declaring one twice in the same place is an error.
  declare(identifier: ScriptIdentifier, value: unknown, constant: boolean) {
    const { name, start } = identifier;

    if(this.locals.has(name))
      throw new SyntaxError(`"${name}" is already declared (at ${start}).`);

    this.locals.set(name, value);

    if(constant)
      this.constants.add(name);
  }

  // An inner environment whose names come from a computed map (R16): an m-for row with pattern aliases.
  // Reading one tracks the map, so a binding follows what the pattern took its value from.
  derive(derived: DerivedLocals) {
    return new Environment(this.bindings, { derived, parent: this, props: this.props });
  }

  // A copy of this environment's own names, for the next turn of a `for` loop (R16): as in JavaScript, each
  // turn has its own `let` names, so a function made in one turn keeps that turn's values.
  fork() {
    const copy = new Environment(this.bindings, { derived: this.derived, locals: new Map(this.locals), parent: this.parent, props: this.props });

    for(const name of this.constants)
      copy.constants.add(name);

    return copy;
  }

  // An inner environment: its names shadow this one's, and everything else is looked up here.
  extend(locals: Map<string, unknown>) {
    return new Environment(this.bindings, { locals, parent: this, props: this.props });
  }

  // A ref among setup()'s bindings unwraps to its value, as in Vue, so `submitting` reads
  // `submitting.value`. Local names and props are plain values and never unwrap. Reading inside an
  // effect tracks it like any other read. A name nobody defines is undefined, with a warning.
  read(identifier: ScriptIdentifier): unknown {
    const { name } = identifier;

    if(this.locals.has(name))
      return this.locals.get(name);

    if(this.derived?.names.has(name))
      return this.derived.values.value.get(name);

    if(this.parent)
      return this.parent.read(identifier);

    if(Object.hasOwn(this.bindings, name)) {
      const value = this.bindings[name];

      return isRef(value) ? value.value : value;
    }

    if(Object.hasOwn(this.props, name))
      return this.props[name];

    if(Object.hasOwn(GLOBALS, name))
      return GLOBALS[name];

    if(DEVELOPMENT)
      console.warn(`[mana] "${name}" isn't defined by setup() or props (at ${identifier.start}).`);

    return undefined;
  }

  // `name = value`. A local name is simply replaced, unless it's a const. A binding must be a ref, which is written through
  // `.value` (as in Vue), or a computed value that can be written (a model's, F14). Anything else setup()
  // returned can't be replaced, since nothing would notice, and other computed values are read-only.
  assign(identifier: ScriptIdentifier, value: unknown) {
    const { name, start } = identifier;

    if(this.locals.has(name)) {
      if(this.constants.has(name))
        throw new TypeError(`Can't assign to "${name}": it's a constant (at ${start}).`);

      this.locals.set(name, value);

      return;
    }

    if(this.derived?.names.has(name))
      throw new TypeError(`Can't assign to "${name}": m-for takes it from the row's value (at ${start}).`);

    if(this.parent) {
      this.parent.assign(identifier, value);

      return;
    }

    if(Object.hasOwn(this.bindings, name)) {
      const binding = this.bindings[name];

      if(binding instanceof Signal || binding instanceof WritableComputed)
        binding.value = value;
      else
        throw new TypeError(`Can't assign to "${name}": only a ref from setup() can be assigned (at ${start}).`);

      return;
    }

    // Props belong to the parent, so they're read-only, except one that m-model on the tag fills: writing
    // it writes the parent's value (C4).
    if(Object.hasOwn(this.props, name)) {
      if(!Reflect.set(this.props, name, value))
        throw new TypeError(`Can't assign to "${name}": props are read-only (at ${start}).`);

      return;
    }

    throw new ReferenceError(`"${name}" isn't defined by setup() or props (at ${start}).`);
  }
}
