export { default as Application } from '#engine/Application';
export { default as Component } from '#engine/Component';

export interface ComponentData {
  [key: string]: any;
}

export type ComponentDataBuilder = () => ComponentData;

export interface ComponentDefinition {
  setup: ComponentDataBuilder;
  template?: string;
}

export interface ComponentRegistry {
  [key: string]: ComponentDefinition;
}
