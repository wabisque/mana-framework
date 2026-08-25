import type { Environment } from '#engine';
import type { ParseNode, ParseParameter } from '#render';

export { default as Artefact } from '#entity/Artefact';
export { default as Chain } from '#entity/Chain';
export { default as ChainLink } from '#entity/ChainLink';
export { default as Comment } from '#entity/Comment';
export { default as Component } from '#entity/Component';
export { default as Document } from '#entity/Document';
export { default as Element } from '#entity/Element';
export { default as Entity } from '#entity/Entity';
export { default as Expression } from '#entity/Expression';
export { default as Fragment } from '#entity/Fragment';
export { default as List } from '#entity/List';
export { default as Text } from '#entity/Text';

export interface ComponentData {
  [key: string]: any;
}

export type ComponentDataBuilder = () => ComponentData;

export interface ComponentDefinition {
  components?: ComponentRegistry;
  directives?: DirectiveRegistry;
  setup: ComponentDataBuilder;
  style?: ComponentDefinitionStyle;
  template?: string;
}

export interface ComponentDefinitionStyle {
  isScoped?: boolean;
  source: string;
}

export interface ComponentRegistry {
  [key: string]: ComponentDefinition;
}

export interface DirectiveDefinition {

}

export interface DirectiveModifiers {
  [key: string]: true;
}

export interface DirectiveRegistry {
  [key: string]: DirectiveDefinition;
}

export interface ElementTracker {
  attributes: ElementTrackerAttributes;
  events: ElementTrackerEvents;
  model: boolean;
}

export interface ElementTrackerAttributeEntry {
  active: boolean;
  value: any;
}

export interface ElementTrackerAttributes {
  [key: string]: ElementTrackerAttributeEntry;
}

export interface ElementTrackerEventEntry {
  active: boolean;
  listener: EventListener;
}

export interface ElementTrackerEvents {
  [key: string]: ElementTrackerEventEntry;
}

export interface EntityOptions {
  childParseNodes: ParseNode[];
  environment: Environment;
  parseParameters: ParseParameter[];
  isPersistent?: boolean;
  target: ParentNode | Comment;
}

export type EventListener = (...args: any[]) => void;

export interface ListItemEntry {
  value: any;
  key: any;
  index?: number;
}
