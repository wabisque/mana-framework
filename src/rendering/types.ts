export interface ComponentDefinition {
  template?: string;
  setup(): Record<string, unknown>;
}

export interface Entity {
  mount(parent: ParentNode): void;
  unmount(): void;
}
