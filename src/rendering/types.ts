import type { ParseNode } from '#compilation';
import type { Ref } from '#reactivity';

export interface AttributeEventPair {
  type: 'EVENT';
  name: string;
  value: (event: Event) => void;
}

export type AttributePair = AttributeEventPair | AttributePropPair;

export interface AttributePropPair {
  type: 'PROP';
  name: string;
  value: string | (() => unknown);
}

export interface AttributeResult {
  events: Record<string, (event: Event) => void>;
  props: Record<string, string | (() => unknown)>
}

export interface AttributeStrategy {
  readonly priority: number;
  execute(key: string, value: string, context: EntityProxiedContext): AttributePair;
  matches(key: string, value: string, context: EntityProxiedContext): boolean;
}

export interface ComponentDefinition {
  component?: Record<string, ComponentDefinition>;
  setup(): EntityContext;
  template?: string;
}

export interface EntityContext {
  [key: string]: unknown;
}

export interface EntityProxiedContext<TContext extends EntityContext = EntityContext> {
  [key: string]: TContext[keyof TContext] extends Ref<infer IValue> ? IValue : TContext[keyof TContext];
  (): TContext;
}

export interface Entity {
  mount(parent: ParentNode): void;
  unmount(): void;
}

export interface EntityOptions {
  attributes: Record<string, string>;
  children?: ParseNode[];
  context: EntityProxiedContext;
}
