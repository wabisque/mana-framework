import type { Setter } from '#!';
import type {
  ComponentData,
  ComponentRegistry,
  DirectiveModifiers,
  DirectiveRegistry,
} from '#entity';
import type { Reactive } from '#react';
import type { CodeExtract } from '#render';

export { default as Application } from '#engine/Application';
export { default as ChildEnvironment } from '#engine/ChildEnvironment';
export { default as Environment } from '#engine/Environment';
export { default as ParentEnvironment } from '#engine/ParentEnvironment';
export * from '#engine/helpers';

export interface Aspects {
  [key: string]: any;
  [Symbol.iterator](): Generator<PropertyEntry>;
}

export interface AttributePropertyEntry {
  type: 'ATTRIBUTE';
  name: string;
  value: any;
}

export interface AttributeProperty {
  type: 'ATTRIBUTE';
  name: string | null;
  pattern: RegExp | null;
  value: any;
  computed?: boolean;
  dynamic?: boolean;
}

export interface EnvironmentContext {
  components: ComponentRegistry;
  directives: DirectiveRegistry;
}

export type EnvironmentDataBuilder = () => NormalisedComponentData;

export interface ParentEnvironmentOptions {
  dataBuilder?: EnvironmentDataBuilder;
  localContext?: Partial<EnvironmentContext>;
}

export interface EnvironmentScope {
  code: CodeExtract;
  arguments: EnvironmentScopeArguments;
}

export type EnvironmentScopeArguments = Array<any>;

export interface EventPropertyEntry {
  type: 'EVENT';
  name: string;
  event: string;
  listener: EventListener;
  modifiers: DirectiveModifiers;
}

export interface EventProperty {
  type: 'EVENT';
  name: string | null;
  pattern: RegExp | null;
  event: string | null;
  listener: EventListener;
  modifiers: DirectiveModifiers;
  computed?: boolean;
  dynamic?: boolean;
}

export interface ModelPropertyEntry {
  type: 'MODEL';
  name: string | null;
  value: any;
  setter: Setter<any>;
  modifiers: DirectiveModifiers;
}

export interface ModelProperty {
  type: 'MODEL';
  name: string | null;
  pattern: RegExp | null;
  value: any;
  setter: Setter<any>;
  modifiers: DirectiveModifiers;
  computed?: boolean;
  dynamic?: boolean;
}

export type NormalisedComponentData = Reactive<ComponentData>;

export type Property = AttributeProperty | EventProperty | ModelProperty;

export type PropertyEntry = AttributePropertyEntry | EventPropertyEntry | ModelPropertyEntry;
