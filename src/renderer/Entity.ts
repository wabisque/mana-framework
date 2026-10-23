export default abstract class Entity {
  abstract mount(parent: ParentNode, anchor?: Node | null): void;
  
  abstract unmount(): void;
}
