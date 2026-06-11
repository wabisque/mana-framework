import type { ParseAttributeMap, ParseNode } from '#compilation';
import type { Ref } from '#reactivity';

export interface AttributeEmitPair {
  type: 'EVENT';
  name: string;
  value: (event: Event) => void;
}

export type AttributePair = AttributeEmitPair | AttributePropPair;

export interface AttributePropPair {
  type: 'PROP';
  name: string;
  value: string | (() => unknown);
}

export interface AttributeResult {
  emits: Record<string, (event: Event) => void>;
  props: Record<string, string | (() => unknown)>
}

export interface AttributeStrategy {
  readonly priority: number;
  execute(key: string, value: string, context: EntityProxiedContext): AttributePair;
  matches(key: string, value: string, context: EntityProxiedContext): boolean;
}

export interface ComponentDefinition {
  components?: ComponentRegistry;
  setup(): EntityContext;
  template?: string;
}

export interface ComponentRegistry {
  [key: string]: ComponentDefinition;
}

export interface EntityContext {
  [key: string]: unknown;
}

export interface EntityProxiedContext<TContext extends EntityContext = EntityContext> {
  [key: string]: TContext[keyof TContext] extends Ref<infer IValue> ? IValue : TContext[keyof TContext];
  [hidden: symbol]: TContext;
}

export interface Entity {
  mount(parent: ParentNode): void;
  unmount(): void;
}

export interface EntityEmitMap {
  [key: string]: (...args: any[]) => any;
}

export interface EntityOptions {
  attributes: ParseAttributeMap;
  children?: ParseNode[];
  context: EntityProxiedContext;
  registry: Readonly<ComponentRegistry>;
}
