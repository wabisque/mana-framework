import type { BuiltinDirective, GroupedDirectiveName } from "#internal/directive";
import type {
  ScriptAssignmentOperator,
  ScriptBinaryOperator,
  ScriptLogicalOperator,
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
export type ParseExtract = ScriptExtract<ScriptValue> | TemplateExtract;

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

// Where a script value starts in its source, and the terminator it stops at ("}}" or a quote), if any.
export interface ScriptLexOptions {
  start?: number;
  terminator?: string | null;
}

// How a script value is parsed: as one expression (the default), or as body code.
export interface ScriptParseOptions extends ScriptLexOptions {
  syntax?: ScriptSyntax;
}

// `TNode` narrows what the value may be: m-model's extract holds a ScriptIdentifier or ScriptMember,
// and m-on's holds any node or a ScriptBody.
export interface ScriptExtract<TNode extends ScriptValue = ScriptNode> extends SourceSpan {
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
// Function bodies use it too, with the braces in their span.
export interface ScriptBody extends SourceSpan {
  type: "body";
  statements: ScriptStatement[];
}

// A statement in body code: an expression, or `return`, `let`/`const`, `if` or a block.
export type ScriptStatement = ScriptBlock | ScriptDeclaration | ScriptIf | ScriptNode | ScriptReturn;

// `{ statements }` where a statement starts. Its declarations belong to it.
export interface ScriptBlock extends SourceSpan {
  type: "block";
  statements: ScriptStatement[];
}

// A block in progress. It holds statements like body code's root.
export interface ScriptBlockFrame {
  kind: "block";
  mode: ScriptStageMode;
  value: ScriptNode | null;
  pending: ScriptPending[];
  statements: ScriptStatement[];
  start: number;
}

// `let a = 1, b` or `const a = 1`. A const needs a value; destructuring isn't supported.
export interface ScriptDeclaration extends SourceSpan {
  type: "declaration";
  kind: "const" | "let";
  declarators: ScriptDeclarator[];
}

export interface ScriptDeclarator extends SourceSpan {
  type: "declarator";
  name: ScriptIdentifier;
  init: ScriptNode | null;
}

// A declaration in progress: "name" waits for a name, "separator" for `=`, `,` or the end, and after
// `=` it reads the value like any expression.
export interface ScriptDeclarationFrame {
  kind: "declaration";
  declaration: "const" | "let";
  mode: ScriptStageMode;
  value: ScriptNode | null;
  pending: ScriptPending[];
  name: ScriptIdentifier | null;
  declarators: ScriptDeclarator[];
  start: number;
}

// `if (test) consequent else alternate`, with the else optional.
export interface ScriptIf extends SourceSpan {
  type: "if";
  test: ScriptNode;
  consequent: ScriptStatement;
  alternate: ScriptStatement | null;
}

// An `if` in progress. Its phase says what it's reading: the test (after its `(`), the consequent or the
// alternate (one statement each, which the frame holds while it's an expression), or "else": the
// consequent is done, and the next token decides whether an `else` follows.
export interface ScriptIfFrame {
  kind: "if";
  phase: "alternate" | "consequent" | "else" | "test";
  mode: ScriptStageMode;
  value: ScriptNode | null;
  pending: ScriptPending[];
  test: ScriptNode | null;
  consequent: ScriptStatement | null;
  start: number;
}

// `return value`, or `return` alone.
export interface ScriptReturn extends SourceSpan {
  type: "return";
  argument: ScriptNode | null;
}

export interface ScriptReturnFrame {
  kind: "return";
  mode: ScriptStageMode;
  value: ScriptNode | null;
  pending: ScriptPending[];
  start: number;
}

// The frames that hold statements.
export type ScriptStatementFrame = ScriptBlockFrame | ScriptFunctionFrame | ScriptIfFrame | ScriptRootFrame;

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
  optional: boolean;    // `f?.()`: nothing is called, and the chain gives undefined, when f is null or undefined
}

// `[a, b]`. Elements are expressions; holes (`[a, , b]`) and spread (`...a`) aren't supported.
export interface ScriptArray extends SourceSpan {
  type: "array";
  elements: ScriptNode[];
}

// An array literal in progress. `value` is the element being read.
export interface ScriptArrayFrame {
  kind: "array";
  mode: ScriptStageMode;
  value: ScriptNode | null;
  pending: ScriptPending[];
  elements: ScriptNode[];
  start: number;
}

// The `[expression]` after a value, in progress: it becomes a computed member.
export interface ScriptIndexFrame {
  kind: "index";
  mode: ScriptStageMode;
  value: ScriptNode | null;
  pending: ScriptPending[];
  object: ScriptNode;
  optional: boolean;
  start: number;
}

// A call's argument list in progress. `value` is the argument being read.
export interface ScriptCallFrame {
  kind: "call";
  mode: ScriptStageMode;
  value: ScriptNode | null;
  pending: ScriptPending[];
  callee: ScriptNode;
  arguments: ScriptNode[];
  optional: boolean;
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

// `true`, `false` and `null` (reserved words that are values), and numbers.
export interface ScriptLiteral extends SourceSpan {
  type: "literal";
  value: bigint | boolean | number | null;
}

// `left && right`, `left || right`, `left ?? right`: the right side is only evaluated when it's needed.
export interface ScriptLogical extends SourceSpan {
  type: "logical";
  operator: ScriptLogicalOperator;
  left: ScriptNode;
  right: ScriptNode;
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
  statements: ScriptStatement[];
  bodyStart: number | null;
  start: number;
}

export type ScriptNestedFrame = ScriptArrayFrame
  | ScriptBlockFrame
  | ScriptCallFrame
  | ScriptConditionalFrame
  | ScriptDeclarationFrame
  | ScriptFunctionFrame
  | ScriptGroupFrame
  | ScriptIfFrame
  | ScriptIndexFrame
  | ScriptObjectFrame
  | ScriptReturnFrame;

export type ScriptDot = ScriptPunctuator<"dot">;

// `object.property` or `object[expression]`. Chains nest to the left: `a.b.c` is member(member(a, b), c).
// `optional` is `?.`: when the object is null or undefined, the rest of the chain is skipped and the
// whole chain gives undefined.
export type ScriptMember = ScriptComputedMember | ScriptNamedMember;

export interface ScriptNamedMember extends SourceSpan {
  type: "member";
  computed: false;
  optional: boolean;
  object: ScriptNode;
  property: ScriptIdentifier;
}

export interface ScriptComputedMember extends SourceSpan {
  type: "member";
  computed: true;
  optional: boolean;
  object: ScriptNode;
  property: ScriptNode;
}

export type ScriptNode = ScriptArray
  | ScriptArrowFunction
  | ScriptAssignment
  | ScriptBinary
  | ScriptCall
  | ScriptConditional
  | ScriptFunction
  | ScriptGroup
  | ScriptIdentifier
  | ScriptLiteral
  | ScriptLogical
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
export type ScriptPending = ScriptPendingAssignment | ScriptPendingBinary | ScriptPendingLogical | ScriptPendingPrefix;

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

export interface ScriptPendingLogical {
  kind: "logical";
  operator: ScriptLogicalOperator;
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
  | "closeBracket"
  | "closeParenthesis"
  | "colon"
  | "comma"
  | "dot"
  | "openBrace"
  | "openBracket"
  | "optionalChain"
  | "question"
  | "semicolon";

export type ScriptQuestion = ScriptPunctuator<"question">;

export type ScriptCloseBracket = ScriptPunctuator<"closeBracket">;

export type ScriptOpenBracket = ScriptPunctuator<"openBracket">;

export type ScriptOptionalChain = ScriptPunctuator<"optionalChain">;

export type ScriptSemicolon = ScriptPunctuator<"semicolon">;

// What a script value is parsed as: one expression (the default), or "body": an expression if the
// code is one, and function-body statements otherwise.
export type ScriptSyntax = "body" | "expression" | "iteration";

// Anything a script value can be parsed as: an expression, body code, or m-for's `item in list`.
export type ScriptValue = ScriptBody | ScriptIteration | ScriptNode;

// m-for's value (R7): `item in list`, `(item, index) in list`, or `(value, key, index) in object`, with
// `of` as well as `in`. The aliases are the names each row gets; `iterable` is what's looped over.
export interface ScriptIteration extends SourceSpan {
  type: "iteration";
  aliases: ScriptIdentifier[];
  iterable: ScriptNode;
}

export type ScriptReader<TToken extends ScriptToken = ScriptToken> = Reader<TToken, ScriptCursorMode>;

export type ScriptRefiner<TToken extends ScriptToken = ScriptToken> = Refiner<ScriptStage, TToken>;

export type ScriptRefinerMap = RefinerMap<ScriptToken, ScriptStage>;

export interface ScriptRootFrame {
  kind: "root";
  mode: ScriptStageMode;
  value: ScriptNode | null;
  pending: ScriptPending[];
  statements: ScriptStatement[];   // only used by body code
  aliases: ScriptIdentifier[];     // only used by m-for's `item in list`
}

// What the innermost frame expects next. "key" and "colon" only occur inside an object; "property" is
// the name after a `.`. The rest walk through a function's header: "name" (a name or `(`), "parenthesis"
// (`(`), "parameter" (a name or `)`), "separator" (`,` or `)`), "arrow" (an arrow function's `=>`) and
// "brace" (the body's `{`).
// m-for's root starts in "alias" (a name or `(`), reads a list in brackets with "parameter" and
// "separator", then waits in "in" for `in` or `of`.
export type ScriptStageMode = "alias"
  | "arrow"
  | "brace"
  | "colon"
  | "in"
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

// A number as written; `value` is what it stands for.
export interface ScriptNumber extends SourceSpan {
  type: "number";
  value: bigint | number;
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
  | ScriptCloseBracket
  | ScriptCloseParenthesis
  | ScriptColon
  | ScriptComma
  | ScriptDot
  | ScriptIdentifier
  | ScriptKeyword
  | ScriptNumber
  | ScriptOpenBrace
  | ScriptOpenBracket
  | ScriptOpenParenthesis
  | ScriptOperator
  | ScriptOptionalChain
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
  dynamic: ScriptExtract | null;   // a dynamic argument, `:[name]`: the expression between the brackets
  value: ScriptExtract<ScriptValue> | null;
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

export type TemplateSlotDirective = BuiltinDirective<"slot">;

export type TemplateForDirective = BuiltinDirective<"for">;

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
