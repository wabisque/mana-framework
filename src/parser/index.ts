import type { BuiltinDirective, GroupedDirectiveName } from "#internal/directive";
import type {
  ScriptAssignmentOperator,
  ScriptBinaryOperator,
  ScriptOperatorSymbol,
  ScriptPrefixOperator,
} from "#internal/script";
import type Cursor from "#parser/Cursor";
import type ScriptStage from "#parser/ScriptStage";
import type TemplateStage from "#parser/TemplateStage";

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
export type ParseExtract = ScriptExtract<ScriptBody | ScriptNode> | TemplateExtract;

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

// `TNode` narrows what the value may be: m-model's extract holds a ScriptIdentifier or ScriptMember,
// and m-on's holds any node or a ScriptBody.
export interface ScriptExtract<TNode extends ScriptBody | ScriptNode = ScriptNode> extends SourceSpan {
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

// Function-body code: statements separated by `;`. Empty statements (`;;`, a trailing `;`, or no
// code at all) are allowed and leave nothing behind. Its span is the whole value, up to the terminator.
export interface ScriptBody extends SourceSpan {
  type: "body";
  statements: ScriptNode[];
}

// `=>`. `block` records whether a `{` follows, which makes the body a block rather than an expression
// (an object literal needs brackets there: `() => ({ a })`).
export interface ScriptArrow extends SourceSpan {
  type: "arrow";
  block: boolean;
}

// `(a, b) => body` or `a => body`. The body is an expression, or a block of statements after `{`.
export interface ScriptArrowFunction extends SourceSpan {
  type: "arrowFunction";
  parameters: ScriptIdentifier[];
  body: ScriptBody | ScriptNode;
}

// `left operator right`. Chains nest by precedence: `a < b === c` is binary(binary(a, <, b), ===, c).
export interface ScriptBinary extends SourceSpan {
  type: "binary";
  operator: ScriptBinaryOperator;
  left: ScriptNode;
  right: ScriptNode;
}

// `callee(arguments)`. Binds as tightly as `.`, so `a.b(c).d` is member(call(member(a, b), [c]), d).
export interface ScriptCall extends SourceSpan {
  type: "call";
  callee: ScriptNode;
  arguments: ScriptNode[];
}

// A call's argument list in progress. `value` is the argument being read.
export interface ScriptCallFrame {
  kind: "call";
  mode: ScriptStageMode;
  value: ScriptNode | null;
  pending: ScriptPending[];
  callee: ScriptNode;
  arguments: ScriptNode[];
  start: number;
}

export type ScriptCloseBrace = ScriptPunctuator<"closeBrace">;

export type ScriptCloseParenthesis = ScriptPunctuator<"closeParenthesis">;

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

// `true`, `false` and `null`: reserved words that are values. Numbers will join them later.
export interface ScriptLiteral extends SourceSpan {
  type: "literal";
  value: boolean | null;
}

// The stage's bookkeeping. The root frame is the value itself. Each `{` opens an object frame on
// top of it and its `}` closes it, like open elements in TemplateStage; each `?` opens a
// conditional frame, which closes once its alternate is finished.
export type ScriptFrame = ScriptNestedFrame | ScriptRootFrame;

// `(expression)`. Kept as its own node so its span includes the brackets.
export interface ScriptGroup extends SourceSpan {
  type: "group";
  expression: ScriptNode;
}

// A group in progress.
export interface ScriptGroupFrame {
  kind: "group";
  mode: ScriptStageMode;
  value: ScriptNode | null;
  pending: ScriptPending[];
  start: number;
}

// `function name(a, b) { statements }`, with the name optional.
export interface ScriptFunction extends SourceSpan {
  type: "function";
  name: ScriptIdentifier | null;
  parameters: ScriptIdentifier[];
  body: ScriptBody;
}

// A function in progress. Its header (name, parameters) is read with its own modes; once its `{`
// arrives (`bodyStart`), it holds statements like the root of body code.
export interface ScriptFunctionFrame {
  kind: "function";
  arrow: boolean;      // an arrow function: its header ends with `=>`, and it has no name
  concise: boolean;    // an arrow function whose body is an expression; it closes like a conditional
  mode: ScriptStageMode;
  value: ScriptNode | null;
  pending: ScriptPending[];
  name: ScriptIdentifier | null;
  parameters: ScriptIdentifier[];
  statements: ScriptNode[];
  bodyStart: number | null;
  start: number;
}

export type ScriptNestedFrame = ScriptCallFrame
  | ScriptConditionalFrame
  | ScriptFunctionFrame
  | ScriptGroupFrame
  | ScriptObjectFrame;

export type ScriptDot = ScriptPunctuator<"dot">;

// `object.property`. Chains nest to the left: `a.b.c` is member(member(a, b), c).
export interface ScriptMember extends SourceSpan {
  type: "member";
  object: ScriptNode;
  property: ScriptIdentifier;
}

export type ScriptNode = ScriptArrowFunction
  | ScriptAssignment
  | ScriptBinary
  | ScriptCall
  | ScriptConditional
  | ScriptFunction
  | ScriptGroup
  | ScriptIdentifier
  | ScriptLiteral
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

export type ScriptOpenBrace = ScriptPunctuator<"openBrace">;

// `(`. Whether it opens an arrow function's parameters can only be seen after its `)`, so the lexer
// looks ahead and records it here.
export interface ScriptOpenParenthesis extends SourceSpan {
  type: "openParenthesis";
  arrow: boolean;
}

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

export type ScriptPunctuatorType = "closeBrace"
  | "closeParenthesis"
  | "colon"
  | "comma"
  | "dot"
  | "openBrace"
  | "question"
  | "semicolon";

export type ScriptQuestion = ScriptPunctuator<"question">;

export type ScriptSemicolon = ScriptPunctuator<"semicolon">;

// What a script value is parsed as: one expression (the default), or "body": an expression if the
// code is one, and function-body statements otherwise.
export type ScriptSyntax = "body" | "expression";

export type ScriptReader<TToken extends ScriptToken = ScriptToken> = Reader<TToken, ScriptCursorMode>;

export type ScriptRefiner<TToken extends ScriptToken = ScriptToken> = Refiner<ScriptStage, TToken>;

export type ScriptRefinerMap = RefinerMap<ScriptToken, ScriptStage>;

export interface ScriptRootFrame {
  kind: "root";
  mode: ScriptStageMode;
  value: ScriptNode | null;
  pending: ScriptPending[];
  statements: ScriptNode[];   // only used by body code
}

// What the innermost frame expects next. "key" and "colon" only occur inside an object; "property" is
// the name after a `.`. The rest walk through a function's header: "name" (a name or `(`), "parenthesis"
// (`(`), "parameter" (a name or `)`), "separator" (`,` or `)`), "arrow" (an arrow function's `=>`) and
// "brace" (the body's `{`).
export type ScriptStageMode = "arrow"
  | "brace"
  | "colon"
  | "key"
  | "name"
  | "operand"
  | "operator"
  | "parameter"
  | "parenthesis"
  | "property"
  | "separator";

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

export type ScriptToken = ScriptArrow
  | ScriptCloseBrace
  | ScriptCloseParenthesis
  | ScriptColon
  | ScriptComma
  | ScriptDot
  | ScriptIdentifier
  | ScriptKeyword
  | ScriptOpenBrace
  | ScriptOpenParenthesis
  | ScriptOperator
  | ScriptQuestion
  | ScriptSemicolon
  | ScriptString
  | ScriptTerminator;

// Every script node type keyed by its `type`, bodies included: what the evaluator dispatches on.
export type ScriptNodeMap = { [TNode in ScriptBody | ScriptNode as TNode["type"]]: TNode };

export type ScriptTokenMap = TokenMap<ScriptToken>;

/* ---------- template ---------- */

export interface TemplateAttribute extends SourceSpan {
  type: "attribute";
  key: string;
  value: string | null;
}

export type TemplateArtefact = TemplateTag<"artefact">;

export type TemplateBindDirective = BuiltinDirective<"bind">;

// One tag of an m-if chain, with the directive that decides it: m-if and m-else-if hold a test,
// m-else's value is null.
export interface TemplateBranch {
  directive: TemplateBranchDirective;
  tag: TemplateTag;
}

export type TemplateBranchDirective = BuiltinDirective<GroupedDirectiveName<"selection">>;

export interface TemplateComment extends SourceSpan {
  type: "comment";
  content: string;
}

export type TemplateComponent = TemplateTag<"component">;

// An m-if tag and the m-else-if / m-else tags that follow it, grouped once the template is parsed.
export interface TemplateConditional extends SourceSpan {
  type: "conditional";
  branches: TemplateBranch[];
}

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
  value: ScriptExtract<ScriptBody | ScriptNode> | null;
  modifiers: TemplateDirectiveModifiers;
  isCustom: boolean;
}

export type TemplateDirectiveModifiers = Readonly<Record<string, true>>;

export type TemplateElement = TemplateTag<"element">;

export type TemplateElseDirective = BuiltinDirective<"else">;

export type TemplateElseIfDirective = BuiltinDirective<"elseIf">;

export interface TemplateEndTag extends SourceSpan {
  type: "endTag";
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
  | TemplateConditional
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
  type: "startTag";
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
  type: "tagCap";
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
