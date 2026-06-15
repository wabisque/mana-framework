import { Getter, Setter } from '#!';
import type { CONTEXT_PROXY_SYMBOL } from '#internal/rendering';
import type { Document } from '#rendering';

export interface AttributeContext {
  [key: string]: Getter;
}

export interface AttributeModel<TValue = any> {
  argument: string,
  modifiers: DirectiveModifiers,
  set: Setter<TValue>;
}

export type AttributeProxiedContext<TContext extends AttributeContext = any> = {
  readonly [key in keyof TContext]: ReturnType<TContext[key]>;
} & { readonly [CONTEXT_PROXY_SYMBOL]: TContext };

export interface DirectiveContext<TMode extends DirectiveMode = any> {
  argument?: string;
  value: DirectiveContextValue<TMode>;
  modifiers: DirectiveModifiers;
}

export type DirectiveContextValue<TMode extends DirectiveMode = any> = (TMode extends 'EVENT' ? EventListener
  : (TMode extends 'MODEL' ? AttributeModel : Getter)) | null;

export type DirectiveCallback<TMode extends DirectiveMode = any> = (document: Document, context: DirectiveContext<TMode>) => void

export type DirectiveMode = 'BINDING' | 'EVENT' | 'MODEL';

export interface DirectiveModifiers {
  [key: string]: boolean;
};

export interface DirectiveOptions<TMode extends DirectiveMode = any> {
  callback: DirectiveCallback<TMode>;
  mode: TMode;
  name: string;
  symbol?: DirectiveSymbol;
}

export type DirectiveSymbol = ':' | '@';

export interface EventContext {
  [key: string]: Set<EventListener>;
}
