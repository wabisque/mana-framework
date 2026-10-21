import type ScriptCursor from "#parser/ScriptCursor";
import type ScriptStage from "#parser/ScriptStage";
import type TemplateCursor from "#parser/TemplateCursor";
import type TemplateStage from "#parser/TemplateStage";

export { default as ScriptCursor } from "#parser/ScriptCursor";
export { default as ScriptLexer } from "#parser/ScriptLexer";
export { default as ScriptStage } from "#parser/ScriptStage";
export { default as TemplateCursor } from "#parser/TemplateCursor";
export { default as TemplateLexer } from "#parser/TemplateLexer";
export { default as TemplateParser } from "#parser/TemplateParser";
export { default as TemplateStage } from "#parser/TemplateStage";

export type ScriptCursorMode = "default";

export interface ScriptExtract {
  node: ScriptNode;
  terminator: ScriptTerminator | null;
  source: string;
  start: number;
  end: number;
}

export interface ScriptIdentifier {
  type: "identifier";
  name: string;
  source: string;
  start: number;
  end: number;
}

export interface ScriptKeyword {
  type: "keyword";
  name: string;
  source: string;
  start: number;
  end: number;
}

export type ScriptNode = ScriptIdentifier;

export type ScriptReader<TToken extends ScriptToken = ScriptToken> = (cursor: ScriptCursor
) => TToken | null;

export type ScriptRefiner<TToken extends ScriptToken = ScriptToken> = (stage: ScriptStage, token: TToken) => void;

export type ScriptRefinerMap = { [TKey in keyof ScriptTokenMap]: ScriptRefiner<ScriptTokenMap[TKey]> };

export type ScriptStageMode = "operand" | "operator";

export interface ScriptTerminator {
  type: "terminator";
  value: string;
  source: string;
  start: number;
  end: number;
}

export type ScriptToken = ScriptIdentifier | ScriptKeyword | ScriptTerminator;

export type ScriptTokenMap = { [TToken in ScriptToken as TToken["type"]]: TToken };

export interface TemplateAttribute {
  type: "attribute";
  key: string;
  value: string | null;
  source: string;
  start: number;
  end: number;
}

export type TemplateBindDirective = TemplateBindPointDirective | TemplateBindSpeadDirective;

export interface TemplateBindPointDirective {
  type: "directive";
  name: "bind";
  argument: string | ScriptExtract;
  value: ScriptExtract | null;
  modifiers: {};
  tag: null;
  isCustom: false;
  source: string;
  start: number;
  end: number;
}

export interface TemplateBindSpeadDirective {
  type: "directive";
  name: "bind";
  argument: null;
  value: ScriptExtract;
  modifiers: {};
  tag: null;
  isCustom: false;
  source: string;
  start: number;
  end: number;
}

export interface TemplateComment {
  type: "comment";
  content: string;
  source: string;
  start: number;
  end: number;
}

export type TemplateCursorMode = "default" | "parameter";

export interface TemplateCustomDirective {
  type: "directive";
  name: string;
  argument: null;
  value: ScriptExtract | null;
  modifiers: TemplateDirectiveModifiers;
  tag: null;
  isCustom: true;
  source: string;
  start: number;
  end: number;
}

export type TemplateDirective = TemplateBindDirective | TemplateCustomDirective | TemplateIfDirective;

export interface TemplateDirectiveModifiers {
  [key: string]: true;
}

export type TemplateDocument = TemplateElement;

export interface TemplateDocumentBuffer {
  startTag: TemplateStartTag;
  parameters: TemplateParameter[];
}

export interface TemplateElement {
  type: "element";
  startTag: TemplateStartTag;
  tagCap: TemplateTagCap;
  endTag: TemplateEndTag | null;
  parameters: TemplateParameter[];
  children: TemplateNode[];
  source: string;
  start: number;
  end: number;
}

export interface TemplateEndTag {
  type: "end_tag";
  tag: string;
  source: string;
  start: number;
  end: number;
}

export interface TemplateIfDirective {
  type: "directive";
  name: "if";
  argument: null;
  value: ScriptExtract;
  modifiers: {};
  tag: "control";
  isCustom: false;
  source: string;
  start: number;
  end: number;
}

export interface TemplateInterpolation {
  type: "interpolation";
  value: ScriptExtract;
  source: string;
  start: number;
  end: number;
}

export type TemplateNode = TemplateComment | TemplateDocument | TemplateInterpolation | TemplateText;

export type TemplateNodeMap = { [TNode in TemplateNode as TNode["type"]]: TNode };

export type TemplateParameter = TemplateAttribute | TemplateDirective;

export type TemplateReader<TToken extends TemplateToken = TemplateToken> = (cursor: TemplateCursor
) => TToken | null;

export type TemplateRefiner<TToken extends TemplateToken = TemplateToken> = (stage: TemplateStage, token: TToken) => void;

export type TemplateRefinerMap = { [TKey in keyof TemplateTokenMap]: TemplateRefiner<TemplateTokenMap[TKey]> };

export interface TemplateStartTag {
  type: "start_tag";
  kind: TemplateTagKind;
  tag: string;
  name: string;
  isVoid: boolean;
  source: string;
  start: number;
  end: number;
}

export interface TemplateTagCap {
  type: "tag_cap";
  sealed: boolean;
  source: string;
  start: number;
  end: number;
}

export type TemplateTagKind = "artefact" | "component" | "element";

export interface TemplateText {
  type: "text";
  content: string;
  source: string;
  start: number;
  end: number;
}

export type TemplateToken = TemplateComment | TemplateEndTag | TemplateInterpolation | TemplateParameter | TemplateStartTag | TemplateTagCap | TemplateText;

export type TemplateTokenMap = { [TToken in TemplateToken as TToken["type"]]: TToken };
