import type { TemplateNode, TemplateParameter } from "#parser";
import Entity from "#renderer/Entity";
import Renderer from "#renderer/Renderer";
import { unreachable } from "#utilities/core";

export default class ElementEntity extends Entity {
  private readonly children;
  private readonly parameters;
  private readonly root;

  constructor(tag: string, parameters: readonly TemplateParameter[], children: readonly TemplateNode[]) {
    super();

    this.root = document.createElement(tag);
    this.parameters = parameters;
    this.children = Renderer.exec(children);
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
