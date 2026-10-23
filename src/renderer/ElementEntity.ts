import type { RenderScope, TagUsage } from "#renderer";
import Entity from "#renderer/Entity";
import Renderer from "#renderer/Renderer";
import { unreachable } from "#utilities/core";

export default class ElementEntity extends Entity {
  private readonly children;
  private readonly parameters;
  private readonly root;

  constructor(name: string, scope: RenderScope, usage: TagUsage) {
    super();

    this.root = document.createElement(name);
    this.parameters = usage.parameters;
    this.children = Renderer.exec(usage.children, scope);
  }

  mount(parent: ParentNode, anchor: Node | null = null) {
    for(const child of this.children)
      child.mount(this.root);

    for(const parameter of this.parameters) {
      switch(parameter.type) {
        case "attribute":
          this.root.setAttribute(parameter.key, parameter.value ?? "");
          break;
        case "directive":
          break;   // directives take effect once reactivity exists (R3)
        default:
          unreachable(parameter);
      }
    }

    parent.insertBefore(this.root, anchor);
  }

  unmount() {
    for(const child of this.children)
      child.unmount();

    for(const parameter of this.parameters) {
      switch(parameter.type) {
        case "attribute":
          this.root.removeAttribute(parameter.key);
          break;
        case "directive":
          break;
        default:
          unreachable(parameter);
      }
    }

    this.root.remove();
  }
}
