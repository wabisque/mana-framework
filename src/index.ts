export type SignalGetter<TValue> = () => TValue;

export type SignalSetter<TValue> = (value: TValue) => void;

export type SignalSubscriber = () => void;

export interface TemplateContext {
  mode: 'TEXT' | 'EXPRESSION';
  body: string;
  braces: string;
  tokens: TemplateToken[];
}

export interface TemplateElementToken {
  type: 'ELEMENT';
  tag: string;
  attributes: TemplateTokenAttribute[];
  children: TemplateToken[];
}

export interface TemplateExpressionToken {
  type: 'EXPRESSION';
  value: string;
}

export interface TemplateTextToken {
  type: 'TEXT';
  source: string;
  value: string;
}

export type TemplateToken = TemplateElementToken | TemplateExpressionToken | TemplateTextToken;

export type TemplateTokenAttribute = TemplateTokenBindingAttribute | TemplateTokenStaticAttribute;

export interface TemplateTokenBindingAttribute {
  type: 'BINDING';
  source: string;
  name: string | null;
  value: string | null;
  general: boolean;
}

export interface TemplateTokenStaticAttribute {
  type: 'STATIC';
  name: string;
  value: string | null;
}

export * from '#compiler';
export * from '#reactivity';
