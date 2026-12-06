import { Signal } from "@mana-js/reactivity";
import { DEVELOPMENT } from "@mana-js/shared/mode";
import type { ComponentBindings } from "#core";

// One component's template refs (C17): what `ref="name"` in its template fills. A ref setup() returns
// under that name gets the element (or, on a component's tag, its public instance) once it's built, and
// null once it's gone; so does the ref useTemplateRef("name") gave, which needn't be returned. Inside an
// m-for row a ref holds a list, one item per row. A name that fills nothing warns, once.
export default class TemplateRefs {
  private bindings: ComponentBindings;
  private readonly declared;
  private readonly owner;
  private readonly warned;

  constructor(owner: string) {
    this.bindings = {};
    this.declared = new Map<string, Signal<unknown>>();
    this.owner = owner;
    this.warned = new Set<string>();
  }

  // setup()'s bindings, once it has run: refs it returns are filled too.
  adopt(bindings: ComponentBindings) {
    this.bindings = bindings;
  }

  // The ref useTemplateRef(name) reads from: one per name, however often it's asked for.
  declare(name: string) {
    const existing = this.declared.get(name);

    if(existing)
      return existing;

    const created = new Signal<unknown>(null);

    this.declared.set(name, created);

    return created;
  }

  attach(name: string, value: unknown, list: boolean) {
    for(const target of this.targets(name))
      target.value = list ? [...(Array.isArray(target.value) ? target.value : []), value] : value;
  }

  detach(name: string, value: unknown, list: boolean) {
    for(const target of this.targets(name)) {
      if(list)
        target.value = Array.isArray(target.value) ? target.value.filter(item => item !== value) : [];
      else if(target.value === value)
        target.value = null;
    }
  }

  private targets(name: string) {
    const binding = Object.hasOwn(this.bindings, name) ? this.bindings[name] : undefined;
    const targets = [this.declared.get(name), binding instanceof Signal ? binding : undefined].filter(target => target !== undefined);

    if(DEVELOPMENT && !targets.length && !this.warned.has(name)) {
      this.warned.add(name);
      console.warn(`[mana] ref="${name}" in <${this.owner}> fills nothing: setup() returns no ref "${name}", and nothing asks for it with useTemplateRef("${name}").`);
    }

    return targets;
  }
}
