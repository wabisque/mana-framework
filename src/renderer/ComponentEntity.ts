import type { Component, ComponentBindings } from "#!";
import { createComponentRegistry } from "#internal/component";
import { untrack } from "#internal/tracking";
import { Scope } from "#reactivity";
import type { ComponentUsage, RenderScope } from "#renderer";
import Entity from "#renderer/Entity";
import Environment from "#renderer/Environment";
import Renderer from "#renderer/Renderer";

// One use of a component: the instance R1 describes. It runs the definition's setup() once and renders
// its template in a render scope of its own, so the template sees *its* bindings and components.
export default class ComponentEntity extends Entity {
  // Runs setup(). TypeScript already requires an object, but a plain-JavaScript component could return
  // anything, so this checks at runtime too.
  private static setup(component: Component): ComponentBindings {
    const bindings = component.setup?.() ?? {};

    if(typeof bindings != "object" || bindings == null)
      throw new Error("setup() must return an object of bindings.");

    return bindings;
  }

  readonly usage;

  private readonly children: Entity[];
  private readonly scope: Scope;

  // The template is the definition's, unless the usage brings one: the root passes its mount
  // target's HTML that way, so mount() never writes onto the developer's definition (R2).
  constructor(definition: Component, scope: Pick<RenderScope, "globals">, usage: ComponentUsage | null = null) {
    super();

    const template = usage?.template ?? definition.template;

    if(template == null)
      console.warn("[mana] A component has no template; it renders nothing.");

    this.usage = usage;

    // Everything setup() and the template's entities create (effects, computed values, child
    // components' scopes) belongs to this scope; a scope created inside another belongs to it too.
    this.scope = new Scope();

    // Building is untracked: if this component is created inside an effect (an m-if branch, later),
    // what setup() reads mustn't become that effect's dependencies.
    this.children = untrack(() => this.scope.run(() => Renderer.exec(template ?? "", {
      components: createComponentRegistry(definition.components),
      environment: new Environment(ComponentEntity.setup(definition)),
      globals: scope.globals,
    })));
  }

  mount(parent: ParentNode, anchor: Node | null = null) {
    for(const child of this.children)
      child.mount(parent, anchor);
  }

  // Takes the DOM out and disposes the scope, which stops every effect the instance owns (R9).
  unmount() {
    for(const child of this.children)
      child.unmount();

    this.scope.dispose();
  }
}
