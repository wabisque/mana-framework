export interface EntityToken {
  type: 'ENTITY';
  tag: string;
  attributes: TokenAttribute[];
  directives: TokenDirective[];
  children: Token[];
}

export interface ExpressionToken {
  type: 'EXPRESSION';
  value: string;
}

export type Getter<TValue = any> = () => TValue;

export interface PlainToken {
  type: 'PLAIN';
  value: string;
}

export type Subscriber = () => void;

export type Token = EntityToken | ExpressionToken | PlainToken;

export interface TokenAttribute {
  name: string;
  value: string;
}

export interface TokenBindDirective {
  type: 'BIND';
  name: string;
  value: string;
}

export type TokenDirective = TokenBindDirective | TokenElseDirective | TokenElseIfDirective | TokenEventDirective | TokenIfDirective;

export interface TokenElseIfDirective {
  type: 'ELSE_IF';
  value: string;
}

export interface TokenElseDirective {
  type: 'ELSE';
}

export interface TokenEventDirective {
  type: 'EVENT';
  name: string;
  modifiers: string[];
  value: string;
}

export interface TokenIfDirective {
  type: 'IF';
  value: string;
}

export interface TokenModelDirective {
  type: 'MODEL';
  name: string;
  value: string;
}

export type Tokenizer = (source: string, start: number, peek: TokenizerPeek, bail?: RegExp) => TokenizerResult | null;

export interface TokenizerEntityContext {
  source: string;
  attributeName: string;
  attributeValue: string;
  tab: string;
  tag: string;
  cap: string;
  braces: string;
  index: number;
  children: Token[];
  attributes: Record<string, string>;
  cancelled: boolean;
  peek: TokenizerPeek;
}

export interface TokenizerExpressionContext {
  buffer: string;
  tab: string;
  cap: string;
  braces: string;
  index: number;
  cancelled: boolean;
}

export type TokenizerPeek = (source: string, start: number, options?: TokenizerPeekOptions) => TokenizerResult | null;

export interface TokenizerPeekOptions {
  pure?: boolean;
  bail?: RegExp;
}

export type TokenizerResult = [tokens: Token[], offset: number];

export * from '#core';
export * from '#reactivity';
export * from '#rendering';
export * from '#util';
