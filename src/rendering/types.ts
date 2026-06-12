import type { ParseAttributeMap, ParseNode } from '#compilation';
import type { CONTEXT_PROXY_SYMBOL } from '#internal/rendering';
import type { Ref } from '#reactivity';

export type AttributeAttrProxiedContext<TContext extends AttributeAttrContext = AttributeAttrContext> = {
  readonly [key in keyof TContext]: ReturnType<TContext[key]>;
}
  & { readonly [CONTEXT_PROXY_SYMBOL]: TContext };

export interface AttributeAttrContext {
  [key: string]: () => any;
}

export interface AttributeAttrPair {
  type: 'ATTR';
  name: string;
  value: () => any;
}

export interface AttributeEventContext {
  [key: string]: (event: Event) => void;
}

export interface AttributeEventPair {
  type: 'EVENT';
  name: string;
  value: (event: Event) => void;
}

export type AttributePair = AttributeAttrPair | AttributeEventPair;

export interface AttributeResult {
  attrs: AttributeAttrProxiedContext;
  events: AttributeEventContext;
}

export interface AttributeStrategy {
  readonly priority: number;
  execute(key: string, value: string, context: EntityProxiedContext): AttributePair;
  matches(key: string, value: string, context: EntityProxiedContext): boolean;
}

export interface ComponentDefinition {
  components?: ComponentRegistry;
  setup(options: ComponentSetupOptions): EntityContext;
  template?: string;
}

export interface ComponentRegistry {
  [key: string]: ComponentDefinition;
}

export interface ComponentSetupOptions {
  attrs: AttributeAttrProxiedContext;
}

export interface EntityContext {
  [key: string]: any;
}

export type EntityProxiedContext<TContext extends EntityContext = EntityContext> = {
  [key in keyof TContext]: TContext[key] extends Ref<infer IValue>
  ? IValue
  : TContext[key];
}
  & { [CONTEXT_PROXY_SYMBOL]: TContext; };

export interface Entity {
  mount(parent: ParentNode): void;
  unmount(): void;
}

export interface EntityOptions {
  attributes: ParseAttributeMap;
  children?: ParseNode[];
  context: EntityProxiedContext;
  registry: Readonly<ComponentRegistry>;
}
