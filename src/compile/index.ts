import { ComponentDefinition, type Environment } from '#core';

export interface CodeResult {
  code: string;
  accessor: boolean;
  func: boolean;
  terminated: boolean;
  source: string;
  start: number;
  end: number;
}

export type LexMode = 'CLOSING_TAG' | 'CLOSING_TAGGED' | 'DEFAULT' | 'OPENING_TAG' | 'OPENING_TAGGED' | 'PARAMETER' | 'PARAMETER_ASSIGNED_EXPRESSION' | 'PARAMETER_ASSIGNED_VALUE' | 'PARAMETER_EXPRESSION' | 'PARAMETER_NAME' | 'PARAMETER_VALUE';

export type LexStrategyAction = (source: string, index: number, mode: LexMode) => LexStrategyResult | null;

export interface LexStrategyResult {
  tokens: LexToken[];
  mode?: LexMode;
}

export type LexTokenType = 'CLOSING_TAG' | 'COMMENT' | 'EXPRESSION' | 'OPENING_TAG' | 'PARAMETER_ASSIGN' | 'PARAMETER_NAME' | 'PARAMETER_VALUE' | 'SPACE' | 'TAG_CAP' | 'TAG_CAP_SLASHED' | 'TAG_TAB' | 'TAG_TAB_SLASHED' | 'TEXT';

export interface LexToken {
  type: LexTokenType;
  value: string;
  source: string;
  start: number;
  end: number;
  code?: LexTokenCodeMeta;
  directive?: LexTokenDirectiveMeta;
}

export interface LexTokenCodeMeta {
  accessor: boolean;
  func: boolean;
}

export interface LexTokenDirectiveMeta {
  name: string;
  argument: string | null;
  modifiers: Record<string, true>;
}

export interface ParseDirectiveParameter {
  type: 'DIRECTIVE';
  key: string;
  name: string;
  argument: string | null;
  modifiers: Record<string, true>;
  value: string | null;
  accessor: boolean;
  func: boolean;
  source: LexToken[];
  start: number;
  end: number;
}

export type ParseParameter = ParseDirectiveParameter | ParsePlainParameter;

export interface ParsePlainParameter {
  type: 'PLAIN';
  name: string;
  value: string | null;
  source: LexToken[];
  start: number;
  end: number;
}

export interface ParseCommentNode {
  type: 'COMMENT';
  content: string;
  source: LexToken[],
  start: number;
  end: number;
}

export interface ParseDocumentNode {
  type: 'DOCUMENT';
  tag: string;
  definition?: ComponentDefinition | null;
  parameters: ParseParameter[];
  children: ParseNode[];
  closed: boolean;
  source: LexToken[];
  start: number;
  end: number;
}

export interface ParseExpressionNode {
  type: 'EXPRESSION';
  code: string;
  source: LexToken[],
  start: number;
  end: number;
}

export type ParseNode = ParseCommentNode | ParseDocumentNode | ParseExpressionNode | ParseTextNode;

export interface ParseTextNode {
  type: 'TEXT';
  content: string;
  source: LexToken[],
  start: number;
  end: number;
}

export type ParseStrategyAction = (source: LexToken[], index: number, environment: Environment) => ParseNode | null;

export { default as Lexer } from '#compile/Lexer';
export { default as Parser } from '#compile/Parser';
export { default as Renderer } from '#compile/Renderer';
