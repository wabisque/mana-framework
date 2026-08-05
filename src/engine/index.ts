import { Getter } from '#!';
import type Chain from '#engine/Chain';
import type Document from '#engine/Document';
import type Environment from '#engine/Environment';
import type { REACTIVE_TARGET } from '#internal/reactive';
import type { ParseNode, ParseParameter } from '#rendering';

export { default as Application } from '#engine/Application';
export { default as Chain } from '#engine/Chain';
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

export interface ChainConditionedLink {
  document: Document;
  condition: Getter<any>;
}

export interface ChainFallbackLink {
  document: Document;
}

export type ChainLink = ChainConditionedLink | ChainFallbackLink;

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

export interface DocumentAttribute {
  type: 'ATTRIBUTE';
  name: string | null;
  pattern: RegExp | null;
  value: any;
  computed?: boolean;
}

export interface DocumentAttributeEntry {
  type: 'ATTRIBUTE';
  name: string;
  value: any;
}

export interface DocumentAttrs {
  [key: string]: any;
  [Symbol.iterator](): Generator<DocumentPropertyEntry>;
}

export interface DocumentEvent {
  type: 'EVENT';
  name: string | null;
  pattern: RegExp | null;
  event: string | null;
  listener: EventListener;
  modifiers: Record<string, true>;
  computed?: boolean;
}

export interface DocumentEventEntry {
  type: 'EVENT';
  name: string;
  event: string;
  listener: EventListener;
  modifiers: Record<string, true>;
};

export type DocumentProperty = DocumentAttribute | DocumentEvent;

export type DocumentPropertyEntry = DocumentAttributeEntry | DocumentEventEntry;

export interface EntityOptions {
  chain?: Chain;
  children: ParseNode[];
  environment: Environment;
  parameters: ParseParameter[];
  persistent?: boolean;
  target: ParentNode | Comment;
}

export interface EnvironmentContext {
  components: ComponentRegistry;
  directives: DirectiveRegistry;
}

export interface EnvironmentExtensionOptions {
  data?: ((old: NormalisedComponentData) => NormalisedComponentData) | EnvironmentScope;
  local?: EnvironmentContext;
}

export interface EnvironmentScope {
  code: string;
  args: EnvironmentScopeArgs;
}

export type EnvironmentScopeArgs = Array<any>;

export type EventListener = (...args: any[]) => void;

export type NormalisedComponentData = ComponentData
  & { [REACTIVE_TARGET]: ComponentData };
