import type Environment from '#engine/Environment';
import type { REACTIVE_TARGET } from '#internal/reactive';
import type { ParseNode } from '#rendering';

export { default as Application } from '#engine/Application';
export { default as Comment } from '#engine/Comment';
export { default as Component } from '#engine/Component';
export { default as ComponentShell } from '#engine/ComponentShell';
export { default as Document } from '#engine/Document';
export { default as Element } from '#engine/Element';
export { default as ElementShell } from '#engine/ElementShell';
export { default as Entity } from '#engine/Entity';
export { default as Environment } from '#engine/Environment';
export { default as Expression } from '#engine/Expression';
export { default as Fragment } from '#engine/Fragment';
export { default as FragmentShell } from '#engine/FragmentShell';
export * from '#engine/helpers';
export { default as Shell } from '#engine/Shell';
export { default as Text } from '#engine/Text';

export interface ComponentData {
  [key: string]: any;
}

export type ComponentDataBuilder = () => ComponentData;

export interface ComponentDefinition {
  components?: ComponentRegistry;
  directives?: DirectiveRegistry;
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

export interface EntityOptions {
  children: ParseNode[];
  environment: Environment;
  target: ParentNode;
}

export interface EnvironmentContext {
  components: ComponentRegistry;
  directives: DirectiveRegistry;
}

export interface EnvironmentExtensionOptions {
  data?: NormalisedComponentData | ((old: NormalisedComponentData) => NormalisedComponentData);
  local?: EnvironmentContext;
}

export type NormalisedComponentData = ComponentData
  & { [REACTIVE_TARGET]: ComponentData };
