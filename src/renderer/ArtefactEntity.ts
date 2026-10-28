import TagEntity from "#renderer/TagEntity";

// A built-in component: `<Component :is>`, `<Slot>` or `<Template>`. It has no element of its own, so its
// entities go where it stands, unless it keeps an anchor to mark its place (`<Component :is>`).
export default abstract class ArtefactEntity extends TagEntity {
  mount(parent: ParentNode, anchor: Node | null = null) {
    for(const child of this.children)
      child.mount(parent, anchor);
  }
}
