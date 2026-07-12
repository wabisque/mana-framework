export { default as Application } from '#engine/Application';
export { default as Component } from '#engine/Component';
export { default as Environment } from '#engine/Environment';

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

export interface DirectiveDefinition {

}

export interface DirectiveRegistry {
  [key: string]: DirectiveDefinition;
}

export interface EnvironmentContext {
  components: ComponentRegistry;
  directives: DirectiveRegistry;
}
