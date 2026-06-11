import type { ComponentDefinition, ComponentRegistry } from '#rendering';

export type LexMode = 'DEFAULT' | 'EXPRESSION' | 'TAG' | 'TAG_ATTRIBUTE' | 'TAG_VALUE';

export interface LexExecutionOptions {
  mode: LexMode;
  fetch(index: number): LexStrategy | null;
  switch(mode: LexMode): void;
}

export interface LexExecutionResult {
  next: number;
  token: LexToken;
}

export interface LexStrategy {
  readonly priority: number;
  execute(source: string, index: number, options: LexExecutionOptions): LexExecutionResult | null;
  matches(source: string, index: number, options: LexExecutionOptions): boolean;
}

export type LexTokenType = 'EXPRESSION' | 'EXPRESSION_CAP' | 'EXPRESSION_TAB' | 'TAG' | 'TAG_ASSIGN' | 'TAG_ATTRIBUTE' | 'TAG_CAP' | 'TAG_SLASHED_CAP' | 'TAG_SLASHED_TAB' | 'TAG_SPACE' | 'TAG_TAB' | 'TAG_VALUE' | 'TEXT' | 'VOID_TAG' | 'VOID_TAG_VALUE';

export interface LexToken {
  type: LexTokenType;
  value: string;
  source: string;
}

export interface ParseAttributeMap {
  [key: string]: string;
}

export interface ParseComponentNode {
  type: 'COMPONENT';
  definition: ComponentDefinition;
  tag: string;
  attributes: ParseAttributeMap;
  children: ParseNode[];
}

export interface ParseElementNode {
  type: 'ELEMENT';
  tag: string;
  attributes: ParseAttributeMap;
  children: ParseNode[];
}

export interface ParseExecutionOptions {
  define(name: string): ComponentDefinition | null;
  fetch(index: number): ParseStrategy | null;
  peek(index: number): ParseExecutionResult | null;
}

export interface ParseExecutionResult {
  next: number;
  node: ParseNode;
}

export interface ParseExpressionNode {
  type: 'EXPRESSION';
  value: string;
}

export type ParseNode = ParseComponentNode | ParseElementNode | ParseExpressionNode | ParseTextNode;

export interface ParserOptions {
  globalRegistry: ComponentRegistry;
  localRegistry?: ComponentRegistry;
}

export interface ParseStrategy {
  readonly priority: number;
  execute(tokens: LexToken[], index: number, options: ParseExecutionOptions): ParseExecutionResult | null;
  matches(tokens: LexToken[], index: number, options: ParseExecutionOptions): boolean;
}

export interface ParseTextNode {
  type: 'TEXT';
  value: string;
}
