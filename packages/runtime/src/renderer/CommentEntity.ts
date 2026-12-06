import type { UnmountOptions } from "#renderer";
import Entity from "#renderer/Entity";

export default class CommentEntity extends Entity {
  private readonly root;
  
  constructor(content: string) {
    super();

    this.root = document.createComment(content);
  }

  mount(parent: ParentNode, anchor: Node | null = null) {
    parent.insertBefore(this.root, anchor);
  }

  override first() {
    return this.root;
  }

  override owns(node: Node) {
    return node == this.root;
  }

  unmount(options: UnmountOptions = {}) {
    if(!options.detached)
      this.root.remove();
  }
}
