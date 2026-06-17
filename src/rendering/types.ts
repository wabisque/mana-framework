import { Getter, Setter } from '#!';
import type { CONTEXT_PROXY_SYMBOL } from '#internal/rendering';
import type { Document } from '#rendering';

export type Attribute = BindingAttribute | EventAttribute | PlainAttribute;

export type AttributeAction<TValue = any> = (value: TValue) => void;

export interface AttributeContext {
  [key: string]: Attribute | Attribute[];
}

export type AttributeProxiedContext<TContext extends AttributeContext = any> = {
  readonly [key in keyof TContext]: TContext[key] extends Attribute[] ? string
  : (TContext[key] extends BindingAttribute ? ReturnType<TContext[key]['value']>
    : TContext[key] extends PlainAttribute ? TContext[key]['value'] : never);
} & { readonly [CONTEXT_PROXY_SYMBOL]: Attribute[] };

export interface BindingAttribute<TValue = any> {
  type: 'BINDING';
  name: string;
  value: Getter<TValue>;
}

export interface DirectiveContext {
  argument?: string;
  value: string | Getter;
  modifiers: DirectiveModifiers;
}

export type DirectiveCallback = (document: Document, context: DirectiveContext) => void

export interface DirectiveModifiers {
  [key: string]: boolean;
};

export interface DirectiveOptions {
  callback: DirectiveCallback;
  name: string;
  raw?: boolean;
  symbol?: DirectiveSymbol;
}

export type DirectiveSymbol = ':' | '@';

export interface EventAttribute<TListener extends EventListener = any> {
  type: 'EVENT';
  listener: TListener;
  name: string;
}

export type EventListener = (...args: any[]) => void;

export interface PlainAttribute {
  type: 'PLAIN';
  name: string;
  value: string;
}
