import { ParseAttributeMap, ParseNode } from '#compilation';
import type { Environment } from '#core';
import { CONTEXT_PROXY_SYMBOL } from '#internal/rendering';
import type { Ref } from '#reactivity';
import { AttributeProxiedContext } from '../types.ts';

export interface ComponentDefinition<TContext extends EntityContext = any> {
  components?: ComponentRegistry;
  setup(options: ComponentSetupOptions): TContext;
  template?: string;
}

export interface ComponentRegistry {
  [key: string]: ComponentDefinition;
}

export interface ComponentSetupOptions {
  attrs: AttributeProxiedContext;
}

export interface EntityContext {
  [key: string]: any;
}

export type EntityProxiedContext<TContext extends EntityContext = any> = {
  [key in keyof TContext]: TContext[key] extends Ref<infer IValue>
  ? IValue
  : TContext[key];
} & { [CONTEXT_PROXY_SYMBOL]: TContext; };

export interface Entity {
  mount(): void;
  unmount(): void;
}

export interface EntityOptions {
  attributes: ParseAttributeMap;
  children?: ParseNode[];
  environment: Environment;
  target: ParentNode;
}
