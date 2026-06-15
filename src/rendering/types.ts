import type { CONTEXT_PROXY_SYMBOL } from '#internal/rendering';
import type { Document } from '#rendering';

export interface AttributeContext {
  [key: string]: () => any;
}

export type AttributeProxiedContext<TContext extends AttributeContext = any> = {
  readonly [key in keyof TContext]: ReturnType<TContext[key]>;
} & { readonly [CONTEXT_PROXY_SYMBOL]: TContext };

export interface DirectiveContext<TMode extends DirectiveMode = any> {
  argument: string | null;
  value: (TMode extends 'EVENT' ? EventListener : () => any) | null;
  modifiers: Record<string, true>;
}

export type DirectiveCallback<TMode extends DirectiveMode = any> = (document: Document, context: DirectiveContext<TMode>) => void

export type DirectiveMode = 'BINDING' | 'EVENT';

export interface DirectiveOptions<TMode extends DirectiveMode = any> {
  callback: DirectiveCallback<TMode>;
  mode: TMode;
  name: string;
  symbol?: DirectiveSymbol;
}

export type DirectiveSymbol = ':' | '@';

export interface EventContext {
  [key: string]: EventListener;
}
