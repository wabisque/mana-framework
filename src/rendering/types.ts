export interface ComponentDefinition {
  component?: Record<string, ComponentDefinition>;
  setup(): Record<string, unknown>;
  template?: string;
}

export interface Entity {
  mount(parent: ParentNode): void;
  unmount(): void;
}
