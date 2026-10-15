import Entity from "#renderer/Entity";
import Renderer from "#renderer/Renderer";

export default class ComponentEntity extends Entity {
  private readonly children: Entity[];

  constructor(template: string) {
    super();

    this.children = Renderer.render(template);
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
