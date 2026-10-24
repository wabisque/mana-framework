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

  abstract unmount(): void;
}
