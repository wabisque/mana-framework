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

export interface DirectiveDescriptor {
  name: string;
  argument: CodeResult | string | false;
  modifiers: Record<string, true>;
}

export interface LexCommentToken {
  type: 'COMMENT';
  value: string;
  source: string;
  start: number;
  end: number;
}

export interface LexExpressionToken {
  type: 'EXPRESSION';
  value: CodeResult;
  source: string;
  start: number;
  end: number;
}

export type LexMode = 'CLOSING_TAG' | 'CLOSING_TAGGED' | 'DEFAULT' | 'OPENING_TAG' | 'OPENING_TAGGED' | 'PARAMETER' | 'PARAMETER_ASSIGNED_EXPRESSION' | 'PARAMETER_ASSIGNED_VALUE' | 'PARAMETER_EXPRESSION' | 'PARAMETER_NAME' | 'PARAMETER_VALUE';

export interface LexParameterAssignToken {
  type: 'PARAMETER_ASSIGN';
  value: string;
  source: string;
  start: number;
  end: number;
}

export interface LexParameterNameToken {
  type: 'PARAMETER_NAME';
  value: DirectiveDescriptor | string;
  source: string;
  start: number;
  end: number;
}

export interface LexParameterValueToken {
  type: 'PARAMETER_VALUE';
  value: CodeResult | string;
  source: string;
  start: number;
  end: number;
}

export interface LexSpaceToken {
  type: 'SPACE';
  value: string;
  source: string;
  start: number;
  end: number;
}

export type LexStrategyAction = (source: string, index: number, mode: LexMode) => LexStrategyResult | null;

export interface LexStrategyResult {
  tokens: LexToken[];
  mode?: LexMode;
}

export interface LexTagCapToken {
  type: 'TAG_CAP' | 'TAG_CAP_SLASHED';
  value: string;
  source: string;
  start: number;
  end: number;
}

export interface LexTagToken {
  type: 'CLOSING_TAG' | 'OPENING_TAG';
  value: string;
  source: string;
  start: number;
  end: number;
}

export interface LexTagTabToken {
  type: 'TAG_TAB' | 'TAG_TAB_SLASHED';
  value: string;
  source: string;
  start: number;
  end: number;
}

export interface LexTextToken {
  type: 'TEXT';
  value: string;
  source: string;
  start: number;
  end: number;
}

export type LexToken = LexCommentToken | LexExpressionToken | LexParameterAssignToken | LexParameterNameToken | LexParameterValueToken | LexSpaceToken | LexTagCapToken | LexTagToken | LexTagTabToken | LexTextToken;

export interface ParseDirectiveParameter {
  type: 'DIRECTIVE';
  directive: DirectiveDescriptor;
  value: CodeResult | null;
  source: LexToken[];
  start: number;
  end: number;
}

export type ParseParameter = ParseDirectiveParameter | ParsePlainParameter;

export interface ParsePlainParameter {
  type: 'PLAIN';
  name: string;
  value: string;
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
  code: CodeResult;
  source: LexToken[],
  start: number;
  end: number;
}

export type ParseNode = ParseCommentNode | ParseDocumentNode | ParseExpressionNode | ParseTextNode;

export type ParseStrategyAction = (source: LexToken[], index: number, environment: Environment) => ParseNode | null;

export interface ParseTextNode {
  type: 'TEXT';
  content: string;
  source: LexToken[],
  start: number;
  end: number;
}

export { default as Lexer } from '#compile/Lexer';
export { default as Parser } from '#compile/Parser';
export { default as Renderer } from '#compile/Renderer';
