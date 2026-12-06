import type { BuiltinDirective, GroupedDirectiveName } from "#internal/directive";
import type {
  ScriptAssignmentOperator,
  ScriptBinaryOperator,
  ScriptLogicalOperator,
  ScriptOperatorSymbol,
  ScriptPrefixOperator,
  ScriptUpdateOperator,
} from "#internal/script";
import type Cursor from "#parser/Cursor";
import type FileStage from "#parser/FileStage";
import type ScriptStage from "#parser/ScriptStage";
import type TemplateStage from "#parser/TemplateStage";

export { default as Cursor } from "#parser/Cursor";
export { default as FileLexer } from "#parser/FileLexer";
export { default as FileParser } from "#parser/FileParser";
export { default as FileStage } from "#parser/FileStage";
export { default as Lexer } from "#parser/Lexer";
export { default as ParseError } from "#parser/ParseError";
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

// A place in a source as editors show it: its line and column, both counted from 1.
export interface SourcePoint {
  line: number;
  column: number;
}

/* ---------- shared ---------- */

// What a parser hands back: its result, plus where in the source it came from.
export type ParseExtract = FileExtract | ScriptExtract<ScriptValue> | TemplateExtract;

// Turns the text at the cursor into a token, or returns null to let the next reader try.
export type Reader<TToken extends Token, TMode extends string> = (cursor: Cursor<TMode>) => TToken | null;

// Applies one token to a stage.
export type Refiner<TStage, TToken> = (stage: TStage, token: TToken) => void;

// One refiner per token type, each receiving exactly its own token.
export type RefinerMap<TToken extends Token, TStage> = { [TType in keyof TokenMap<TToken>]: Refiner<TStage, TokenMap<TToken>[TType]> };

export interface Token extends SourceSpan {
  type: string;
}

// ---------- .mana files (F1) ----------

export type FileCursorMode = "default";

// An attribute on a block's tag: `lang="ts"`, or `scoped` with no value.
export interface FileAttribute extends SourceSpan {
  name: string;
  value: string | null;
}

// A file's blocks as the lexer reads them: the template parsed where it is, up to its own `</template>`;
// a script's or style's content as it's written, up to its end tag.
export interface FileTemplateBlock extends SourceSpan {
  type: "template";
  attributes: FileAttribute[];
  content: TemplateExtract;
}

export interface FileTextBlock<TType extends "script" | "style" = "script" | "style"> extends SourceSpan {
  type: TType;
  attributes: FileAttribute[];
  content: SourceSpan;
}

export type FileToken = FileTemplateBlock | FileTextBlock<"script"> | FileTextBlock<"style">;

export type FileReader = Reader<FileToken, FileCursorMode>;

export type FileRefinerMap = RefinerMap<FileToken, FileStage>;

// A file's script: TypeScript with `lang="ts"`, JavaScript without; `source` is its content.
export interface FileScript extends SourceSpan {
  lang: "ts" | "js";
}

// A style: global, or `scoped` to the component's own elements (F3); `source` is its content.
export interface FileStyle extends SourceSpan {
  scoped: boolean;
}

// A `.mana` file, read: its template (parsed and checked), its script if it has one, and its styles.
export interface FileExtract extends SourceSpan {
  template: TemplateExtract;
  // The plain `<script>`, and the `<script setup>` (F10): either, both or neither.
  script: FileScript | null;
  setup: FileScript | null;
  styles: FileStyle[];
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
  // A template literal's `${…}` (R17): a `this` outside any function is reported in the extract, for the
  // value around it, which knows whether it's inside a function, to check.
  deferThis?: boolean;
}

// `TNode` narrows what the value may be: m-model's extract holds a ScriptIdentifier or ScriptMember,
// and m-on's holds any node or a ScriptBody.
export interface ScriptExtract<TNode extends ScriptValue = ScriptNode> extends SourceSpan {
  node: TNode;
  terminator: ScriptTerminator | null;
  // Where a `this` outside any function sits, when the parse was told to leave it to the value around it
  // (`deferThis`); null otherwise.
  thisOutside: number | null;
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

// A statement in body code: an expression, or `return`, `let`/`const`, `if` or a block; since R16 also the
// loops, `break`, `continue`, `try` and `throw`.
export type ScriptStatement = ScriptBlock
  | ScriptBreak
  | ScriptContinue
  | ScriptDeclaration
  | ScriptDoWhile
  | ScriptFor
  | ScriptForIn
  | ScriptForOf
  | ScriptIf
  | ScriptLabeled
  | ScriptNode
  | ScriptReturn
  | ScriptSwitch
  | ScriptThrow
  | ScriptTry
  | ScriptWhile;

// `break` and `continue` (R16): `break` inside a loop or a `switch`, `continue` inside a loop; either can
// name a label around it (R17), whose statement `break` ends, or whose loop `continue` goes on with.
export interface ScriptBreak extends SourceSpan {
  type: "break";
  label: ScriptIdentifier | null;
}

export interface ScriptContinue extends SourceSpan {
  type: "continue";
  label: ScriptIdentifier | null;
}

// `name: statement` (R17): a label, for a `break` or `continue` inside to name.
export interface ScriptLabeled extends SourceSpan {
  type: "labeled";
  label: ScriptIdentifier;
  body: ScriptStatement;
}

// A label waiting for its statement.
export interface ScriptLabelFrame {
  kind: "label";
  mode: ScriptStageMode;
  value: ScriptNode | null;
  pending: ScriptPending[];
  label: ScriptIdentifier;
  start: number;
}

// `switch (discriminant) { case test: statements … default: statements }` (R17). A case's test is null for
// `default`. The cases run from the first whose test is `===` the discriminant (or `default`, when none
// is) to the end, or a `break`.
export interface ScriptSwitch extends SourceSpan {
  type: "switch";
  discriminant: ScriptNode;
  cases: ScriptSwitchCase[];
}

export interface ScriptSwitchCase {
  test: ScriptNode | null;
  statements: ScriptStatement[];
}

// A `switch` in progress, by phase: its `(`, its discriminant, its `{`, then `case` or `default` (or the
// `}`), a case's test up to its `:`, and a case's statements. `statements` is the current case's.
export interface ScriptSwitchFrame {
  kind: "switch";
  phase: "brace" | "case" | "discriminant" | "head" | "statements" | "test";
  mode: ScriptStageMode;
  value: ScriptNode | null;
  pending: ScriptPending[];
  discriminant: ScriptNode | null;
  cases: ScriptSwitchCase[];
  statements: ScriptStatement[];
  start: number;
}

// `while (test) body` (R16).
export interface ScriptWhile extends SourceSpan {
  type: "while";
  test: ScriptNode;
  body: ScriptStatement;
}

// `do body while (test)` (R16): the body runs once before the test.
export interface ScriptDoWhile extends SourceSpan {
  type: "doWhile";
  body: ScriptStatement;
  test: ScriptNode;
}

// `for (init; test; update) body` (R16), each part optional; `init` is a declaration or an expression.
export interface ScriptFor extends SourceSpan {
  type: "for";
  init: ScriptDeclaration | ScriptNode | null;
  test: ScriptNode | null;
  update: ScriptNode | null;
  body: ScriptStatement;
}

// `for (const key in object) body` (R16): the object's enumerable keys. The name is declared with `let`
// or `const` (it may be a pattern), and each turn has its own.
export interface ScriptForIn extends SourceSpan {
  type: "forIn";
  kind: "const" | "let";
  target: ScriptPattern;
  right: ScriptNode;
  body: ScriptStatement;
}

// `for (const item of iterable) body` (R16), declared as for `for…in`.
export interface ScriptForOf extends SourceSpan {
  type: "forOf";
  kind: "const" | "let";
  target: ScriptPattern;
  right: ScriptNode;
  body: ScriptStatement;
}

// A loop in progress (R16). Its phase says what it's reading: "head" waits for a `for`'s `(`; "init",
// "test" and "update" read a `for`'s parts (a `while`'s or `do`'s condition is its "test"); "right" what
// `for…in` or `for…of` loops over; "body" one statement, which the frame holds while it's an expression; and
// "while" waits for a `do`'s `while`.
export interface ScriptLoopFrame {
  kind: "loop";
  loop: "do" | "for" | "forIn" | "forOf" | "while";
  phase: "body" | "head" | "init" | "right" | "test" | "update" | "while";
  mode: ScriptStageMode;
  value: ScriptNode | null;
  pending: ScriptPending[];
  init: ScriptDeclaration | ScriptNode | null;
  binding: { kind: "const" | "let"; target: ScriptPattern } | null;
  test: ScriptNode | null;
  update: ScriptNode | null;
  right: ScriptNode | null;
  body: ScriptStatement | null;
  start: number;
}

// `throw value` (R16).
export interface ScriptThrow extends SourceSpan {
  type: "throw";
  argument: ScriptNode;
}

// `try { … } catch (error) { … } finally { … }` (R16): a catch, a finally, or both. The catch's name is
// optional and may be a pattern.
export interface ScriptTry extends SourceSpan {
  type: "try";
  block: ScriptBlock;
  handler: ScriptCatch | null;
  finalizer: ScriptBlock | null;
}

export interface ScriptCatch extends SourceSpan {
  type: "catch";
  param: ScriptPattern | null;
  body: ScriptBlock;
}

// A `try` in progress (R16). Its phase: "block" (its block, after `{`), "catch" (`catch` or `finally`
// must follow), "param" (a catch's `(name)` or its `{`), "handler" (the catch's block), "caught" (a
// `finally` may follow) and "finalizer" (the finally's block).
export interface ScriptTryFrame {
  kind: "try";
  phase: "block" | "catch" | "caught" | "finalizer" | "handler" | "param";
  mode: ScriptStageMode;
  value: ScriptNode | null;
  pending: ScriptPending[];
  block: ScriptBlock | null;
  param: ScriptPattern | null;
  handler: ScriptCatch | null;
  catchStart: number;
  start: number;
}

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

// `let a = 1, b` or `const { a, b } = c`. A const needs a value, and so does a pattern (R16).
export interface ScriptDeclaration extends SourceSpan {
  type: "declaration";
  kind: "const" | "let";
  declarators: ScriptDeclarator[];
}

export interface ScriptDeclarator extends SourceSpan {
  type: "declarator";
  target: ScriptPattern;
  init: ScriptNode | null;
}

// A declaration in progress: "name" waits for a name or a pattern, "separator" for `=`, `,` or the end,
// and after `=` it reads the value like any expression.
export interface ScriptDeclarationFrame {
  kind: "declaration";
  declaration: "const" | "let";
  mode: ScriptStageMode;
  value: ScriptNode | null;
  pending: ScriptPending[];
  target: ScriptPattern | null;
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

// A `return`, `throw`, `break` or `continue` in progress (R16 added the last three): it ends at `;`, `}` or
// the end of the value. Only `return` and `throw` read a value, which `throw` needs.
export interface ScriptReturnFrame {
  kind: "return";
  keyword: "break" | "continue" | "return" | "throw";
  mode: ScriptStageMode;
  value: ScriptNode | null;
  pending: ScriptPending[];
  label: ScriptIdentifier | null;
  start: number;
}

// The frames that hold statements.
export type ScriptStatementFrame = ScriptBlockFrame
  | ScriptFunctionFrame
  | ScriptIfFrame
  | ScriptLabelFrame
  | ScriptLoopFrame
  | ScriptRootFrame
  | ScriptSwitchFrame;

// `=>`. `block` records whether a `{` follows, which makes the body a block rather than an expression
// (an object literal needs brackets there: `() => ({ a })`).
export interface ScriptArrow extends SourceSpan {
  type: "arrow";
  block: boolean;
}

// `(a, b) => body` or `a => body`. The body is an expression, or a block of statements after `{`.
// Parameters may be patterns with defaults, and the last a rest (R16): `({ id }, n = 1, ...more) => …`.
export interface ScriptArrowFunction extends SourceSpan {
  type: "arrowFunction";
  parameters: ScriptPatternTarget[];
  rest: ScriptPattern | null;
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
  arguments: (ScriptNode | ScriptSpread)[];
  optional: boolean;    // `f?.()`: nothing is called, and the chain gives undefined, when f is null or undefined
}

// `[a, ...b]`. Elements are expressions or spreads (R16); holes (`[a, , b]`) aren't supported.
export interface ScriptArray extends SourceSpan {
  type: "array";
  elements: (ScriptNode | ScriptSpread)[];
}

// An array literal in progress. `value` is the element being read; `spread` is where its `...` started,
// if it has one.
export interface ScriptArrayFrame {
  kind: "array";
  mode: ScriptStageMode;
  value: ScriptNode | null;
  pending: ScriptPending[];
  elements: (ScriptNode | ScriptSpread)[];
  spread: number | null;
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

// A call's argument list in progress, or `new`'s (`construct`, R16). `value` is the argument being read;
// `spread` is where its `...` started, if it has one.
export interface ScriptCallFrame {
  kind: "call";
  mode: ScriptStageMode;
  value: ScriptNode | null;
  pending: ScriptPending[];
  callee: ScriptNode;
  arguments: (ScriptNode | ScriptSpread)[];
  construct: boolean;
  optional: boolean;
  spread: number | null;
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
// `a, b, c`: each expression in turn, giving the last one's value.
export interface ScriptSequence extends SourceSpan {
  type: "sequence";
  expressions: ScriptNode[];
}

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

// `function name(a, b) { statements }`, with the name optional; parameters as for an arrow function.
export interface ScriptFunction extends SourceSpan {
  type: "function";
  name: ScriptIdentifier | null;
  parameters: ScriptPatternTarget[];
  rest: ScriptPattern | null;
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
  parameters: ScriptPatternTarget[];
  rest: ScriptPattern | null;
  statements: ScriptStatement[];
  bodyStart: number | null;
  start: number;
}

export type ScriptNestedFrame = ScriptArrayFrame
  | ScriptBlockFrame
  | ScriptCallFrame
  | ScriptComputedKeyFrame
  | ScriptConditionalFrame
  | ScriptDeclarationFrame
  | ScriptFunctionFrame
  | ScriptGroupFrame
  | ScriptIfFrame
  | ScriptIndexFrame
  | ScriptLabelFrame
  | ScriptLoopFrame
  | ScriptNewFrame
  | ScriptObjectFrame
  | ScriptPatternFrame
  | ScriptReturnFrame
  | ScriptSwitchFrame
  | ScriptTryFrame;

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
  | ScriptNew
  | ScriptObject
  | ScriptRegex
  | ScriptSequence
  | ScriptString
  | ScriptTemplate
  | ScriptThis
  | ScriptUnary
  | ScriptUpdate;

// `this`, inside a function written in the template (R17): what the function was called on. An arrow
// function takes it from around it, as in JavaScript.
export interface ScriptThis extends SourceSpan {
  type: "this";
}

// `new Callee(arguments)`, or `new Callee` with none (R16). The callee is a name or a member chain; the
// first `(` after it holds the arguments, so `new a.B(c).d` is member(new(member(a, B), [c]), d).
export interface ScriptNew extends SourceSpan {
  type: "new";
  callee: ScriptNode;
  arguments: (ScriptNode | ScriptSpread)[];
}

// `new` in progress: it reads its callee, members included, until a `(` starts the arguments (a call frame
// with `construct`), or anything else ends it without them.
export interface ScriptNewFrame {
  kind: "new";
  mode: ScriptStageMode;
  value: ScriptNode | null;
  pending: ScriptPending[];
  start: number;
}

// `{ a: 1, ...b }`: properties and spreads (R16), in order.
export interface ScriptObject extends SourceSpan {
  type: "object";
  properties: (ScriptProperty | ScriptSpread)[];
}

// An object literal in progress; `spread` is where its `...` started, if the property being read is one.
// `accessor` is `get` or `set` once one has been read before a key, and `method` that the property's value
// is a function written after its key (`open() { … }`, R17).
export interface ScriptObjectFrame {
  kind: "object";
  mode: ScriptStageMode;
  key: ScriptObjectKey | null;
  accessor: { kind: "get" | "set"; start: number } | null;
  method: boolean;
  value: ScriptNode | null;
  pending: ScriptPending[];
  properties: (ScriptProperty | ScriptSpread)[];
  spread: number | null;
  start: number;
}

// `[expression]` as an object literal's key (R17): its value, turned into a property key, is the key.
export interface ScriptComputedKey extends SourceSpan {
  type: "computedKey";
  expression: ScriptNode;
}

// A computed key in progress, between its `[` and `]`.
export interface ScriptComputedKeyFrame {
  kind: "computedKey";
  mode: ScriptStageMode;
  value: ScriptNode | null;
  pending: ScriptPending[];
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
export type ScriptPending = ScriptPendingAssignment
  | ScriptPendingBinary
  | ScriptPendingLogical
  | ScriptPendingPrefix
  | ScriptPendingSequence
  | ScriptPendingUpdate;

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

// A comma between expressions, waiting for the one after it.
export interface ScriptPendingSequence {
  kind: "sequence";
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

// What a declaration, a parameter or an m-for alias binds (R16): a name, or a pattern that takes names from
// an object's properties or an array's items.
export type ScriptPattern = ScriptArrayPattern | ScriptIdentifier | ScriptObjectPattern;

// A slot in a pattern or a parameter list: a pattern, or one with a default.
export type ScriptPatternTarget = ScriptPattern | ScriptPatternDefault;

// A pattern with a default, used when what it would take is undefined: `{ a = 1 }`, `(b = 2) => …`.
export interface ScriptPatternDefault extends SourceSpan {
  type: "patternDefault";
  target: ScriptPattern;
  value: ScriptNode;
}

// `[a, , b = 1, ...rest]`: what iterating the value gives, in order; a hole (null) skips one.
export interface ScriptArrayPattern extends SourceSpan {
  type: "arrayPattern";
  elements: (ScriptPatternTarget | null)[];
  rest: ScriptPattern | null;
}

// `{ a, b: c, 'd-e': f = 1, ...rest }`: properties by key; the rest, a name as in JavaScript, gets the others.
export interface ScriptObjectPattern extends SourceSpan {
  type: "objectPattern";
  properties: ScriptPatternProperty[];
  rest: ScriptIdentifier | null;
}

export interface ScriptPatternProperty extends SourceSpan {
  type: "patternProperty";
  key: ScriptPropertyKey;
  value: ScriptPatternTarget;
  shorthand: boolean;
}

// A pattern in progress, or a list of them (R16): an array or object pattern, a function's parameters, or
// m-for's aliases in brackets. Its mode: "parameter" waits for an item (a name, a pattern or `...`), "key"
// for an object pattern's key, "colon" for what follows one, and "separator" for `,`, `=` or the close
// once the item's `target` is read. A default after `=` is read like any expression (`value`, `pending`).
// `restStart` is where the item's `...` began; `rest` holds it once read, and nothing may follow it.
export interface ScriptPatternFrame {
  kind: "pattern";
  shape: "aliases" | "array" | "object" | "parameters";
  mode: ScriptStageMode;
  value: ScriptNode | null;
  pending: ScriptPending[];
  key: ScriptPropertyKey | null;
  target: ScriptPattern | null;
  items: (ScriptPatternTarget | null)[];
  properties: ScriptPatternProperty[];
  rest: ScriptPattern | null;
  restStart: number | null;
  start: number;
}

// A prefix `++` or `--` (R16), waiting for its target like any prefix.
export interface ScriptPendingUpdate {
  kind: "update";
  operator: ScriptUpdateOperator;
  precedence: number;
  start: number;
}

// One of an object literal's properties: `key: value`, a shorthand `key`, a method `key() { … }` (its value
// the function), or an accessor, `get key() { … }` or `set key(value) { … }` (R17).
export interface ScriptProperty extends SourceSpan {
  type: "property";
  kind: "get" | "set" | "value";
  key: ScriptObjectKey;
  value: ScriptNode;
  shorthand: boolean;
}

// A key in an object pattern: a name or a string.
export type ScriptPropertyKey = ScriptIdentifier | ScriptString;

// A key in an object literal: a name, a string, a number (`{ 1: "a" }`), or computed (`{ [name]: on }`).
export type ScriptObjectKey = ScriptComputedKey | ScriptLiteral | ScriptPropertyKey;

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
  | "semicolon"
  | "spread";

export type ScriptQuestion = ScriptPunctuator<"question">;

export type ScriptCloseBracket = ScriptPunctuator<"closeBracket">;

export type ScriptOpenBracket = ScriptPunctuator<"openBracket">;

export type ScriptOptionalChain = ScriptPunctuator<"optionalChain">;

export type ScriptSemicolon = ScriptPunctuator<"semicolon">;

// `...` (R16): spreads what follows into an array, a call's arguments or an object.
export type ScriptEllipsis = ScriptPunctuator<"spread">;

// `...argument` in an array literal, a call's or `new`'s arguments, or an object literal (R16). It isn't a
// value on its own, so it isn't a ScriptNode.
export interface ScriptSpread extends SourceSpan {
  type: "spread";
  argument: ScriptNode;
}

// What a script value is parsed as: one expression (the default), or "body": an expression if the
// code is one, and function-body statements otherwise.
export type ScriptSyntax = "body" | "expression" | "iteration";

// Anything a script value can be parsed as: an expression, body code, or m-for's `item in list`.
export type ScriptValue = ScriptBody | ScriptIteration | ScriptNode;

// m-for's value (R7): `item in list`, `(item, index) in list`, or `(value, key, index) in object`, with
// `of` as well as `in`. The aliases are the names each row gets, each a name or a pattern (R16:
// `({ id, name }, index) in rows`); `iterable` is what's looped over.
export interface ScriptIteration extends SourceSpan {
  type: "iteration";
  aliases: ScriptPattern[];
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
  aliases: ScriptPattern[];        // only used by m-for's `item in list`
}

// What the innermost frame expects next. "key" and "colon" only occur inside an object; "property" is
// the name after a `.`. The rest walk through a function's header: "name" (a name or `(`), "parenthesis"
// (`(`), "parameter" (a name or `)`), "separator" (`,` or `)`), "arrow" (an arrow function's `=>`) and
// "brace" (the body's `{`).
// "keyword" waits for a keyword that continues a statement (R16): a `do`'s `while`, a `try`'s `catch` or
// `finally`, or nothing at all after `break` and `continue`.
// m-for's root starts in "alias" (a name, a pattern or `(`), then waits in "in" for `in` or `of`; a list
// in brackets is read by a pattern frame. Pattern frames use "parameter", "key", "colon" and "separator"
// too (see ScriptPatternFrame).
export type ScriptStageMode = "alias"
  | "arrow"
  | "brace"
  | "colon"
  | "in"
  | "key"
  | "keyword"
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

// `/pattern/flags` (R17). The lexer reads it whole, where a value can start, so it's a token and a node
// alike; its pattern and flags were checked as it was read. Each evaluation makes a new RegExp, as a
// literal does in JavaScript.
export interface ScriptRegex extends SourceSpan {
  type: "regex";
  pattern: string;
  flags: string;
}

// A number as written; `value` is what it stands for.
export interface ScriptNumber extends SourceSpan {
  type: "number";
  value: bigint | number;
}

// `` `text ${expression} text` `` (R16): the text around each expression, escapes cooked, and the
// expressions, each parsed as a value of its own; there's always one more piece of text than expressions.
// The lexer reads it whole, so it's a token and a node alike, as a string is.
export interface ScriptTemplate extends SourceSpan {
  type: "template";
  quasis: string[];
  expressions: ScriptNode[];
  // Where the first `this` outside a function in its expressions sits, for the stage to check (R17).
  thisOutside: number | null;
}

export interface ScriptTerminator extends SourceSpan {
  type: "terminator";
  value: string;
}

// `++a`, `a--` (R16): adds or takes one from what can be assigned to, giving the new value (prefix) or the
// old one (postfix), as a number or a BigInt.
export interface ScriptUpdate extends SourceSpan {
  type: "update";
  operator: ScriptUpdateOperator;
  prefix: boolean;
  argument: ScriptAssignmentTarget;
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
  | ScriptEllipsis
  | ScriptIdentifier
  | ScriptKeyword
  | ScriptNumber
  | ScriptOpenBrace
  | ScriptOpenBracket
  | ScriptOpenParenthesis
  | ScriptOperator
  | ScriptOptionalChain
  | ScriptQuestion
  | ScriptRegex
  | ScriptSemicolon
  | ScriptString
  | ScriptTemplate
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

// Where a template starts in its source, and the tag whose end tag ends it: a `.mana` file's template is
// parsed in place, from just after its `<template>` up to its own `</template>` (F1, F2).
export interface TemplateLexOptions {
  start?: number;
  terminator?: string | null;
}

// `cache: false` parses afresh and keeps nothing: the compiler parses each version of a file once, and
// a long-running dev server would otherwise keep them all.
export interface TemplateParseOptions extends TemplateLexOptions {
  cache?: boolean;
}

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
