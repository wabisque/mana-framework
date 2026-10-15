import { Node, Parameter } from "#parser";
import Entity from "#renderer/Entity";
import Renderer from "#renderer/Renderer";

export default class ElementEntity extends Entity {
  private readonly children;
  private readonly parameters;
  private readonly root;
  
  constructor(tag: string, parameters: Parameter[], children: Node[]) {
    super();

    this.root = document.createElement(tag);
    this.parameters = parameters;
    this.children = Renderer.render(children);
  }

  mount(parent: ParentNode, anchor: globalThis.Node | null = null) {
    for(const child of this.children)
      child.mount(this.root);

    for(const parameter of this.parameters)
      this.root.setAttribute(parameter.key, parameter.value ?? '');

    parent.insertBefore(this.root, anchor);
  }

  unmount() {
    for(const child of this.children)
      child.unmount();

    for(const parameter of this.parameters)
      this.root.removeAttribute(parameter.key);

    this.root.remove();
  }
}
