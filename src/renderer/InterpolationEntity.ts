import type { ScriptExtract } from "#parser";
import Entity from "#renderer/Entity";

export default class InterpolationEntity extends Entity {
  private readonly root;

  constructor(value: ScriptExtract) {
    super();

    this.root = document.createTextNode(`{{ ${value.node.source} }}`);
  }

  mount(parent: ParentNode, anchor: Node | null = null) {
    parent.insertBefore(this.root, anchor);
  }

  unmount() {
    this.root.remove();
  }
}
