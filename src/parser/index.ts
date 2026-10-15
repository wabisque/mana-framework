import type Cursor from "#parser/Cursor";
import type Stage from "#parser/Stage";

export { default as Cursor } from "#parser/Cursor";
export { default as Lexer } from "#parser/Lexer";
export { default as Parser } from "#parser/Parser";
export { default as Stage } from "#parser/Stage";

export interface AttributeParameter {
  type: "attribute";
  key: string;
  value: string | null;
  source: [AttributeToken];
  start: number;
  end: number;
}

export interface AttributeToken {
  type: "attribute";
  key: string;
  value: string | null;
  source: string;
  start: number;
  end: number;
}

export interface CommentToken {
  type: "comment";
  content: string;
  source: string;
  start: number;
  end: number;
}

export interface CommentNode {
  type: "comment";
  content: string;
  source: [CommentToken];
  start: number;
  end: number;
}

export type CursorMode = "default" | "parameter";

export interface DirectiveDefinition {
  argument: DirectiveDefinitionCriterion;
  value: DirectiveDefinitionCriterion;
  modifiers: readonly string[];
}

export type DirectiveDefinitionCriterion = "forbidden" | "optional" | "required";

export interface ElementNode {
  type: "element";
  tag: string;
  name: string;
  parameters: Parameter[];
  children: Node[];
  void: boolean;
  source: [StartTagToken, ...Token[]];
  start: number;
  end: number;
}

export interface EndTagToken {
  type: "endTag";
  tag: string;
  source: string;
  start: number;
  end: number;
}

export type Node = CommentNode | ElementNode | TextNode;

export type Parameter = AttributeParameter;

export type ParameterToken = AttributeToken;

export type Reader<TToken extends Token = Token> = (cursor: Cursor
) => TToken | null;


export type Refiner<TToken extends Token = Token> = (stage: Stage, token: TToken, index: number) => void;

export interface StartTagToken {
  type: "startTag";
  kind: TagTokenKind;
  tag: string;
  name: string;
  source: string;
  start: number;
  end: number;
}

export interface TagCapToken {
  type: "tagCap";
  sealed: boolean;
  source: string;
  start: number;
  end: number;
}

export type TagTokenKind = "artefact" | "component" | "element" | "void-element";

export interface TextNode {
  type: "text";
  content: string;
  source: [TextToken];
  start: number;
  end: number;
}

export interface TextToken {
  type: "text";
  content: string;
  source: string;
  start: number;
  end: number;
}

export type Token = CommentToken | EndTagToken | ParameterToken | StartTagToken | TagCapToken | TextToken;
