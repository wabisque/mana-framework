import type { ComponentBindings } from "#!";
import { GLOBALS } from "#internal/evaluation";
import { isRef } from "#internal/reactivity";
import type { ScriptIdentifier } from "#parser";

// Where a template's names are looked up: the component's bindings first, then a few safe globals.
// Function parameters and m-for's item will add inner environments later.
export default class Environment {
  private readonly bindings;

  constructor(bindings: ComponentBindings) {
    this.bindings = bindings;
  }

  // A ref unwraps to its value, as in Vue, so `submitting` reads `submitting.value`. Reading it inside an
  // effect tracks it like any other read. A name nobody defines is undefined, with a warning.
  read(identifier: ScriptIdentifier): unknown {
    const { name } = identifier;

    if(Object.hasOwn(this.bindings, name)) {
      const value = this.bindings[name];

      return isRef(value) ? value.value : value;
    }

    if(Object.hasOwn(GLOBALS, name))
      return GLOBALS[name];

    console.warn(`[mana] "${name}" isn't defined by setup() (at ${identifier.start}).`);

    return undefined;
  }
}
