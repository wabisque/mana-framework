import type { ComponentDefinition } from "#rendering";

export type LexMode = 'DEFAULT' | 'EXPRESSION';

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

export type LexTokenType = 'EXPRESSION' | 'EXPRESSION_CAP' | 'EXPRESSION_TAB' | 'TEXT';

export interface LexToken {
  type: LexTokenType;
  value: string;
}

export interface ParseComponentNode {
  type: 'COMPONENT';
  definition: ComponentDefinition;
}

export interface ParseExecutionResult {
  next: number;
  node: ParseNode;
}

export interface ParseExpressionNode {
  type: 'EXPRESSION';
  value: string;
}

export type ParseNode = ParseComponentNode | ParseExpressionNode | ParseTextNode;

export interface ParseStrategy {
  readonly priority: number;
  execute(tokens: LexToken[], index: number): ParseExecutionResult | null;
  matches(tokens: LexToken[], index: number): boolean;
}

export interface ParseTextNode {
  type: 'TEXT';
  value: string;
}
