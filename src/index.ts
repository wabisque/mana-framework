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

export type ParseAttribute = ParseBindingAttribute | ParseStaticAttribute;

export interface ParseBindingAttribute {
  type: 'BINDING';
  source: string;
  name: string | null;
  value: string | null;
  general: boolean;
}

export interface ParseStaticAttribute {
  type: 'STATIC';
  name: string;
  value: string | null;
}

export type SignalGetter<TValue> = () => TValue;

export type SignalSetter<TValue> = (value: TValue) => void;

export type SignalSubscriber = () => void;

export * from '#reactivity';
export * from '#rendering';
