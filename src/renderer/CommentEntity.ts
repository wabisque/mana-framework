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

  unmount() {
    this.root.remove();
  }
}
