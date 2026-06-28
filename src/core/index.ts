import { Getter, Setter } from '#!';
import { ParseNode, ParseParameter } from '#compile';
import type Environment from '#core/Environment';
import { type REACTIVE_PROXY_TARGET } from '#internal/react';
import { type Ref } from '#react';

export interface AttributeConfiguration {
  compound?: boolean;
  presence?: boolean;
  render?: AttributeRenderer;
  transform?: AttributeTransformer;
}

export type AttributeRenderer = (target: Element, value: any) => void;

export type AttributeTransformer = (values: any[]) => any;

export interface ComponentDefinition {
  components?: ComponentRegistry;
  setup: EntityDataMapBuilder;
  template?: string;
}

export interface ComponentRegistry {
  [name: string]: ComponentDefinition;
}

export interface ElementConfiguration {
  empty?: boolean;
  model?: ElementConfigurationModelSettings | ((type: any) => ElementConfigurationModelSettings);
}

export interface ElementConfigurationModelSettings {
  attribute: 'checked' | 'value';
  event: 'change' | 'input';
}

export interface ElementModelHandler {
  attribute?: string;
  event?: string;
  listener?: EventListener;
  get: Getter<any>;
  set: Setter<any>;
}

export interface EntityDataMap {
  [key: string]: any;
}

export type EntityDataMapBuilder = () => EntityDataMap;

export type EntityContext<TMap extends EntityDataMap> = {
  [key in keyof TMap]: TMap[key] extends Ref<infer IValue> ? IValue : TMap[key];
} & { [REACTIVE_PROXY_TARGET]: TMap };

export interface EntityOptions {
  environment: Environment;
  target: ParentNode;
  parameters?: ParseParameter[];
  children?: ParseNode[];
}

export interface EnvironmentGlobals {
  readonly components: ComponentRegistry;
}

export interface EnvironmentOptions {
  context: EntityDataMap;
  components?: ComponentRegistry;
}

export interface EventHandler {
  listener: EventListener;
  modifiers: Record<string, true>;
}

export interface PropertyContext<TValue> {
  [key: string]: TValue;
  [Symbol.iterator](): Generator<PropertyContextEntry<TValue>>;
}

export interface PropertyContextEntry<TValue> {
  key: string;
  name: string;
  value: TValue;
}

export type PropertyMap<TValue> = Map<PropertyPointer, TValue>;

export interface PropertyPointer {
  readonly computed?: boolean;
  readonly dynamic?: boolean;
  readonly key: string | false | null;
  readonly name: string | false | null;
}

export type PropertyValueVerifier = (name: string, values: any[]) => any;

export { default as Application } from '#core/Application';
export { default as Comment } from '#core/Comment';
export { default as Component } from '#core/Component';
export { default as Element } from '#core/Element';
export { default as Entity } from '#core/Entity';
export { default as Environment } from '#core/Environment';
export { default as Expression } from '#core/Expression';
export { default as Fragment } from '#core/Fragment';
export * from '#core/helpers';
export { default as Text } from '#core/Text';
