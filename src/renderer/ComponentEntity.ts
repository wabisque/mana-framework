import type { Component } from "#!";
import type { ComponentUsage, RenderScope } from "#renderer";
import Entity from "#renderer/Entity";
import Renderer from "#renderer/Renderer";
import { createComponentRegistry } from "#utilities/component";

// One use of a component: the instance R1 describes. It renders the definition's template in a
// scope of its own, so the template finds the components *its* definition registers.
export default class ComponentEntity extends Entity {
  readonly usage;

  private readonly children: Entity[];

  // The template is the definition's, unless the usage brings one: the root passes its mount
  // target's HTML that way, so mount() never writes onto the developer's definition (R2).
  constructor(definition: Component, scope: Pick<RenderScope, "globals">, usage: ComponentUsage | null = null) {
    super();

    const template = usage?.template ?? definition.template;

    if(template == null)
      console.warn("[mana] A component has no template; it renders nothing.");

    this.usage = usage;
    this.children = Renderer.exec(template ?? "", {
      components: createComponentRegistry(definition.components),
      globals: scope.globals,
    });
  }

  mount(parent: ParentNode, anchor: Node | null = null) {
    for(const child of this.children)
      child.mount(parent, anchor);
  }

  unmount() {
    for(const child of this.children)
      child.unmount();
  }
}
