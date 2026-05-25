export interface ComponentMountOptions {
  props?: { readonly [key: string]: any; };
  registry: Record<string, ComponentOptions>;
}

export interface ComponentOptions<TContext extends Object = any> {
  components?: Record<string, ComponentOptions>;
  setup(props: { readonly [key: string]: any; }): TContext;
  template?: string;
}

export interface ParseContext {
  mode: 'TEXT' | 'EXPRESSION';
  body: string;
  braces: string;
  tokens: ParseToken[];
}

export interface ParseElementToken {
  type: 'ELEMENT';
  tag: string;
  attributes: ParseAttribute[];
  children: ParseToken[];
}

export interface ParseExpressionToken {
  type: 'EXPRESSION';
  value: string;
}

export interface ParseTextToken {
  type: 'TEXT';
  source: string;
  value: string;
}

export type ParseToken = ParseElementToken | ParseExpressionToken | ParseTextToken;

export type ParseAttribute = ParseBindingAttribute | ParseEventAttribute | ParseStaticAttribute;

export interface ParseBindingAttribute {
  type: 'BINDING';
  name: string;
  value: string;
}

export interface ParseEventAttribute {
  type: 'EVENT';
  name: string;
  value: string;
  modifiers: string[];
}

export interface ParseStaticAttribute {
  type: 'STATIC';
  name: string;
  value: string;
}

export type SignalGetter<TValue> = () => TValue;

export type SignalSetter<TValue> = (value: TValue) => void;

export type SignalSubscriber = () => void;

export * from '#core';
export * from '#reactivity';
export * from '#util';
