import type { Getter, Setter } from '#!';
import type Environment from '#engine/Environment';
import type { Reactive } from '#reactivity';
import type { ParseNode, ParseParameter } from '#rendering';

export { default as Application } from '#engine/Application';
export { default as Chain } from '#engine/Chain';
export { default as ChainLink } from '#engine/ChainLink';
export { default as ChildEnvironment } from '#engine/ChildEnvironment';
export { default as Comment } from '#engine/Comment';
export { default as Component } from '#engine/Component';
export { default as Document } from '#engine/Document';
export { default as Element } from '#engine/Element';
export { default as Entity } from '#engine/Entity';
export { default as Environment } from '#engine/Environment';
export { default as Expression } from '#engine/Expression';
export { default as Fragment } from '#engine/Fragment';
export { default as List } from '#engine/List';
export { default as ParentEnvironment } from '#engine/ParentEnvironment';
export { default as Text } from '#engine/Text';
export * from '#engine/helpers';

export interface ChainLinkOptions {
  type: string;
  getter: Getter<any>;
}

export interface ComponentData {
  [key: string]: any;
}

export type ComponentDataBuilder<TData extends ComponentData> = () => TData;

export interface ComponentDefinition<TData extends ComponentData> {
  components?: ComponentRegistry;
  directives?: DirectiveRegistry;
  setup: ComponentDataBuilder<TData>;
  template?: string;
}

export interface ComponentRegistry {
  [key: string]: ComponentDefinition<any>;
}

export interface DirectiveDefinition {

}

export interface DirectiveModifiers {
  [key: string]: true;
}

export interface DirectiveRegistry {
  [key: string]: DirectiveDefinition;
}

export interface DocumentAspects {
  [key: string]: any;
  [Symbol.iterator](): Generator<DocumentPropertyEntry>;
}

export interface DocumentAttribute {
  type: 'ATTRIBUTE';
  name: string | null;
  pattern: RegExp | null;
  value: any;
  computed?: boolean;
  dynamic?: boolean;
}

export interface DocumentAttributeEntry {
  type: 'ATTRIBUTE';
  name: string;
  value: any;
}

export interface DocumentEvent {
  type: 'EVENT';
  name: string | null;
  pattern: RegExp | null;
  event: string | null;
  listener: EventListener;
  modifiers: DirectiveModifiers;
  computed?: boolean;
  dynamic?: boolean;
}

export interface DocumentEventEntry {
  type: 'EVENT';
  name: string;
  event: string;
  listener: EventListener;
  modifiers: DirectiveModifiers;
};

export interface DocumentModel {
  type: 'MODEL';
  name: string | null;
  pattern: RegExp | null;
  value: any;
  setter: Setter<any>;
  modifiers: DirectiveModifiers;
  computed?: boolean;
  dynamic?: boolean;
}

export interface DocumentModelEntry {
  type: 'MODEL';
  name: string | null;
  value: any;
  setter: Setter<any>;
  modifiers: DirectiveModifiers;
}

export type DocumentProperty = DocumentAttribute | DocumentEvent | DocumentModel;

export type DocumentPropertyEntry = DocumentAttributeEntry | DocumentEventEntry | DocumentModelEntry;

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

export interface EnvironmentContext {
  components: ComponentRegistry;
  directives: DirectiveRegistry;
}

export type EnvironmentDataBuilder<TData extends ComponentData> = () => NormalisedComponentData<TData>;

export interface ParentEnvironmentOptions {
  dataBuilder?: EnvironmentDataBuilder<any>;
  localContext?: Partial<EnvironmentContext>;
}

export interface EnvironmentScope {
  code: string;
  args: EnvironmentScopeArgs;
}

export type EnvironmentScopeArgs = Array<any>;

export type EventListener = (...args: any[]) => void;

export interface ListItemEntry {
  value: any;
  key: any;
  index?: number;
}

export type NormalisedComponentData<TData extends ComponentData> = Reactive<TData>;
