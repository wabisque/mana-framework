import type Cursor from "#parser/Cursor";
import type ScriptStage from "#parser/ScriptStage";
import type TemplateStage from "#parser/TemplateStage";
import type { BuiltinDirective } from "#utilities/directive";
import type {
  ScriptAssignmentOperator,
  ScriptBinaryOperator,
  ScriptOperatorSymbol,
  ScriptPrefixOperator,
} from "#utilities/script";

export { default as Cursor } from "#parser/Cursor";
export { default as Lexer } from "#parser/Lexer";
export { default as Parser } from "#parser/Parser";
export { default as ScriptLexer } from "#parser/ScriptLexer";
export { default as ScriptParser } from "#parser/ScriptParser";
export { default as ScriptStage } from "#parser/ScriptStage";
export { default as Stage } from "#parser/Stage";
export { default as TemplateLexer } from "#parser/TemplateLexer";
export { default as TemplateParser } from "#parser/TemplateParser";
export { default as TemplateStage } from "#parser/TemplateStage";

// Where a token or node sits in the source it came from.
export interface SourceSpan {
  source: string;
  start: number;
  end: number;
}

/* ---------- shared ---------- */

// What a parser hands back: its result, plus where in the source it came from.
export type ParseExtract = ScriptExtract | TemplateExtract;

// Turns the text at the cursor into a token, or returns null to let the next reader try.
export type Reader<TToken extends Token, TMode extends string> = (cursor: Cursor<TMode>) => TToken | null;

// Applies one token to a stage.
export type Refiner<TStage, TToken> = (stage: TStage, token: TToken) => void;

// One refiner per token type, each receiving exactly its own token.
export type RefinerMap<TToken extends Token, TStage> = { [TType in keyof TokenMap<TToken>]: Refiner<TStage, TokenMap<TToken>[TType]> };

export interface Token extends SourceSpan {
  type: string;
}

// Every token type keyed by its `type`: { attribute: TemplateAttribute, comment: TemplateComment, ... }
export type TokenMap<TToken extends Token> = { [TMember in TToken as TMember["type"]]: TMember };

/* ---------- script ---------- */

export type ScriptCursorMode = "default";

// `TNode` narrows what the value may be: m-model's extract holds a ScriptIdentifier or ScriptMember.
export interface ScriptExtract<TNode extends ScriptNode = ScriptNode> extends SourceSpan {
  node: TNode;
  terminator: ScriptTerminator | null;
}

export interface ScriptIdentifier extends SourceSpan {
  type: "identifier";
  name: string;
}

export interface ScriptKeyword extends SourceSpan {
  type: "keyword";
  name: string;
}

// `target = value`. The target must be something that can be written to.
export interface ScriptAssignment extends SourceSpan {
  type: "assignment";
  operator: ScriptAssignmentOperator;
  target: ScriptAssignmentTarget;
  value: ScriptNode;
}

export type ScriptAssignmentTarget = ScriptIdentifier | ScriptMember;

// `left operator right`. Chains nest by precedence: `a < b === c` is binary(binary(a, <, b), ===, c).
export interface ScriptBinary extends SourceSpan {
  type: "binary";
  operator: ScriptBinaryOperator;
  left: ScriptNode;
  right: ScriptNode;
}

export type ScriptCloseBrace = ScriptPunctuator<"close_brace">;

export type ScriptColon = ScriptPunctuator<"colon">;

export type ScriptComma = ScriptPunctuator<"comma">;

// `test ? consequent : alternate`
export interface ScriptConditional extends SourceSpan {
  type: "conditional";
  test: ScriptNode;
  consequent: ScriptNode;
  alternate: ScriptNode;
}

// A conditional in progress. `value` is the branch being read: the consequent until the `:`,
// then the alternate.
export interface ScriptConditionalFrame {
  kind: "conditional";
  mode: ScriptStageMode;
  value: ScriptNode | null;
  pending: ScriptPending[];
  test: ScriptNode;
  consequent: ScriptNode | null;
  start: number;
}

// The stage's bookkeeping. The root frame is the value itself. Each `{` opens an object frame on
// top of it and its `}` closes it, like open elements in TemplateStage; each `?` opens a
// conditional frame, which closes once its alternate is finished.
export type ScriptFrame = ScriptNestedFrame | ScriptRootFrame;

export type ScriptNestedFrame = ScriptConditionalFrame | ScriptObjectFrame;

export type ScriptDot = ScriptPunctuator<"dot">;

// `object.property`. Chains nest to the left: `a.b.c` is member(member(a, b), c).
export interface ScriptMember extends SourceSpan {
  type: "member";
  object: ScriptNode;
  property: ScriptIdentifier;
}

export type ScriptNode = ScriptAssignment
  | ScriptBinary
  | ScriptConditional
  | ScriptIdentifier
  | ScriptMember
  | ScriptObject
  | ScriptString
  | ScriptUnary;

export interface ScriptObject extends SourceSpan {
  type: "object";
  properties: ScriptProperty[];
}

export interface ScriptObjectFrame {
  kind: "object";
  mode: ScriptStageMode;
  key: ScriptPropertyKey | null;
  value: ScriptNode | null;
  pending: ScriptPending[];
  properties: ScriptProperty[];
  start: number;
}

export type ScriptOpenBrace = ScriptPunctuator<"open_brace">;

// Any operator symbol. Which kind it is (binary, prefix, assignment) depends on where it appears,
// so the stage decides that, not the lexer.
export interface ScriptOperator extends SourceSpan {
  type: "operator";
  symbol: ScriptOperatorSymbol;
}

// An operator waiting for its right operand. Each frame keeps a stack of these: an operator that binds
// tighter waits on top of one that binds looser. Each records its precedence when it's pushed.
export type ScriptPending = ScriptPendingAssignment | ScriptPendingBinary | ScriptPendingPrefix;

export interface ScriptPendingAssignment {
  kind: "assignment";
  operator: ScriptAssignmentOperator;
  precedence: number;
  target: ScriptAssignmentTarget;
}

export interface ScriptPendingBinary {
  kind: "binary";
  operator: ScriptBinaryOperator;
  precedence: number;
  left: ScriptNode;
}

// A prefix operator has no left operand; it keeps its own start so the finished node's source includes it.
export interface ScriptPendingPrefix {
  kind: "prefix";
  operator: ScriptPrefixOperator;
  precedence: number;
  start: number;
}

export interface ScriptProperty extends SourceSpan {
  type: "property";
  key: ScriptPropertyKey;
  value: ScriptNode;
  shorthand: boolean;
}

export type ScriptPropertyKey = ScriptIdentifier | ScriptString;

// Punctuation carries no data beyond its type and position.
export interface ScriptPunctuator<TType extends ScriptPunctuatorType> extends SourceSpan {
  type: TType;
}

export type ScriptPunctuatorType = "close_brace"
  | "colon"
  | "comma"
  | "dot"
  | "open_brace"
  | "question";

export type ScriptQuestion = ScriptPunctuator<"question">;

export type ScriptReader<TToken extends ScriptToken = ScriptToken> = Reader<TToken, ScriptCursorMode>;

export type ScriptRefiner<TToken extends ScriptToken = ScriptToken> = Refiner<ScriptStage, TToken>;

export type ScriptRefinerMap = RefinerMap<ScriptToken, ScriptStage>;

export interface ScriptRootFrame {
  kind: "root";
  mode: ScriptStageMode;
  value: ScriptNode | null;
  pending: ScriptPending[];
}

// What the innermost frame expects next. "key" and "colon" only occur inside an object;
// "property" is the name after a `.`.
export type ScriptStageMode = "colon" | "key" | "operand" | "operator" | "property";

export interface ScriptString extends SourceSpan {
  type: "string";
  value: string;
}

export interface ScriptTerminator extends SourceSpan {
  type: "terminator";
  value: string;
}

// `operator argument`, such as `!error`. `!!error` nests: unary(!, unary(!, error)).
export interface ScriptUnary extends SourceSpan {
  type: "unary";
  operator: ScriptPrefixOperator;
  argument: ScriptNode;
}

export type ScriptToken = ScriptCloseBrace
  | ScriptColon
  | ScriptComma
  | ScriptDot
  | ScriptIdentifier
  | ScriptKeyword
  | ScriptOpenBrace
  | ScriptOperator
  | ScriptQuestion
  | ScriptString
  | ScriptTerminator;

export type ScriptTokenMap = TokenMap<ScriptToken>;

/* ---------- template ---------- */

export interface TemplateAttribute extends SourceSpan {
  type: "attribute";
  key: string;
  value: string | null;
}

export type TemplateArtefact = TemplateTag<"artefact">;

export type TemplateBindDirective = BuiltinDirective<"bind">;

export interface TemplateComment extends SourceSpan {
  type: "comment";
  content: string;
}

export type TemplateComponent = TemplateTag<"component">;

export type TemplateCursorMode = "default" | "parameter";

export interface TemplateCustomDirective extends TemplateDirectiveDraft {
  isCustom: true;
}

export type TemplateDirective = BuiltinDirective | TemplateCustomDirective;

// The anatomy every directive shares, before its definition is checked.
export interface TemplateDirectiveDraft extends SourceSpan {
  type: "directive";
  name: string;
  argument: string | null;
  value: ScriptExtract | null;
  modifiers: TemplateDirectiveModifiers;
  isCustom: boolean;
}

export type TemplateDirectiveModifiers = Readonly<Record<string, true>>;

export type TemplateElement = TemplateTag<"element">;

export interface TemplateEndTag extends SourceSpan {
  type: "end_tag";
  tagName: string;
}

export type TemplateIfDirective = BuiltinDirective<"if">;

// The nodes of a template, plus the span of source they were parsed from.
export interface TemplateExtract extends SourceSpan {
  nodes: TemplateNode[];
}

export interface TemplateInterpolation extends SourceSpan {
  type: "interpolation";
  value: ScriptExtract;
}

export type TemplateNode = TemplateComment
  | TemplateTag
  | TemplateInterpolation
  | TemplateText;

// Every node type keyed by its `type`.
export type TemplateNodeMap = { [TNode in TemplateNode as TNode["type"]]: TNode };

export type TemplateModelDirective = BuiltinDirective<"model">;

export type TemplateOnDirective = BuiltinDirective<"on">;

export type TemplateParameter = TemplateAttribute | TemplateDirective;

export type TemplateReader<TToken extends TemplateToken = TemplateToken> = Reader<TToken, TemplateCursorMode>;

export type TemplateRefiner<TToken extends TemplateToken = TemplateToken> = Refiner<TemplateStage, TToken>;

export type TemplateRefinerMap = RefinerMap<TemplateToken, TemplateStage>;

export interface TemplateStartTag extends SourceSpan {
  type: "start_tag";
  kind: TemplateTagKind;
  tagName: string;
  name: string;
  isVoid: boolean;
}

// Anything written as a tag: a native element, a component, or an artefact (a built-in component).
// One node type per kind, worked out from TemplateTagKind, so a new kind needs no new interface:
// TemplateTag<"component"> is the component node, and TemplateTag on its own is the union of all three.
export type TemplateTag<TKind extends TemplateTagKind = TemplateTagKind> = { [TKey in TKind]: TemplateTagShape<TKey> }[TKind];

// The fields every tag node has, for one kind. It's an interface rather than an inline object type
// because `children` refers back to TemplateNode, which includes TemplateTag: TypeScript resolves an
// interface's members lazily, so the cycle is fine here but not inside a type alias.
export interface TemplateTagShape<TKind extends TemplateTagKind> extends TemplateTagHead, SourceSpan {
  type: TKind;
  tagCap: TemplateTagCap;
  endTag: TemplateEndTag | null;
  children: TemplateNode[];
}

export interface TemplateTagCap extends SourceSpan {
  type: "tag_cap";
  sealed: boolean;
}

// A tag up to its `>`: what the stage holds while the tag's parameters are still arriving.
export interface TemplateTagHead {
  startTag: TemplateStartTag;
  parameters: TemplateParameter[];
}

export type TemplateTagKind = "artefact" | "component" | "element";

export interface TemplateText extends SourceSpan {
  type: "text";
  content: string;
}

export type TemplateToken = TemplateComment
  | TemplateEndTag
  | TemplateInterpolation
  | TemplateParameter
  | TemplateStartTag
  | TemplateTagCap
  | TemplateText;

export type TemplateTokenMap = TokenMap<TemplateToken>;
