import { LexToken } from '#compilation/tokenization';
import { Environment } from '#core';
import { ComponentDefinition } from '#rendering';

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
  environment: Environment;
  fetch(index?: number): ParseStrategy | null;
  peek(index?: number): ParseExecutionResult | null;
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

export interface ParseStrategy {
  readonly priority: number;
  execute(tokens: LexToken[], index: number, options: ParseExecutionOptions): ParseExecutionResult | null;
  matches(tokens: LexToken[], index: number, options: ParseExecutionOptions): boolean;
}

export interface ParseTextNode {
  type: 'TEXT';
  value: string;
}
