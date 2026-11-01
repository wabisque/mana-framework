export default abstract class Entity {
  // The entities inside this one, for the console tools (`__MANA__`). Most have none.
  get entities(): readonly Entity[] {
    return [];
  }

  abstract mount(parent: ParentNode, anchor?: Node | null): void;

  // Whether a DOM node is this entity's, or inside it, for the console tools. Most own none.
  owns(_node: Node) {
    return false;
  }

  // Runs the onMounted() hooks (R14) of the components inside this entity that haven't run them yet,
  // innermost first. Called once the entity's DOM is in the page: by the app after mounting, and by
  // whatever adds an entity to a page that's already showing (an m-if branch, a new m-for row, a new
  // `<Component :is>` target).
  settle() {
    for(const child of this.entities)
      child.settle();
  }

  // Runs the onActivated() or onDeactivated() hooks (C14) of the components inside this entity, innermost
  // first, when a <KeepAlive> shows or puts away the page it belongs to.
  activate() {
    for(const child of this.entities)
      child.activate();
  }

  deactivate() {
    for(const child of this.entities)
      child.deactivate();
  }

  abstract unmount(): void;
}
