import type {
  ScriptCloseBrace,
  ScriptColon,
  ScriptComma,
  ScriptDot,
  ScriptExtract,
  ScriptFrame,
  ScriptIdentifier,
  ScriptKeyword,
  ScriptNestedFrame,
  ScriptNode,
  ScriptObjectFrame,
  ScriptOpenBrace,
  ScriptOperator,
  ScriptPending,
  ScriptQuestion,
  ScriptRootFrame,
  ScriptString,
  ScriptTerminator,
  SourceSpan,
} from "#parser";
import Stage from "#parser/Stage";
import { CONDITIONAL_PRECEDENCE, isScriptOperator, scriptOperatorPrecedence } from "#utilities/script";

export default class ScriptStage extends Stage<ScriptExtract> {
  private static unexpected(span: SourceSpan) {
    return new Error(`Unexpected "${span.source}" at ${span.start}.`)
  }

  private readonly root: ScriptRootFrame;
  private readonly source;
  private readonly stack: ScriptNestedFrame[];
  private readonly start;
  private terminator: ScriptTerminator | null;

  // The innermost open frame, or the root when nothing is open.
  private get frame(): ScriptFrame {
    return this.stack.at(-1) ?? this.root;
  }

  constructor(source: string, start: number) {
    super();

    this.root = {
      kind: "root",
      mode: "operand",
      value: null,
      pending: [],
    };
    this.source = source;
    this.stack = [];
    this.start = start;
    this.terminator = null;
  }

  // `}` finishes the property in progress (if any), closes the object, and places it as a value.
  close(token: ScriptCloseBrace) {
    this.guard("add to");
    this.settle();

    const frame = this.frame;

    if(frame.kind != "object")
      throw ScriptStage.unexpected(token);

    if(frame.mode != "key")
      this.commit(frame, token);

    this.stack.pop();

    this.place({
      type: "object",
      properties: frame.properties,
      source: this.source.slice(frame.start, token.end),
      start: frame.start,
      end: token.end,
    });
  }

  // `:` sits between an object key and its value, or between a conditional's two branches.
  colon(token: ScriptColon) {
    this.guard("add to");
    this.settle();

    const frame = this.frame;

    if(frame.kind == "object" && frame.mode == "colon") {
      frame.mode = "operand";

      return;
    }

    const valid = frame.kind == "conditional"
      && !frame.consequent
      && frame.mode == "operator"
      && !!frame.value;

    if(valid) {
      this.reduce(frame);

      frame.consequent = frame.value;
      frame.value = null;
      frame.mode = "operand";

      return;
    }

    throw ScriptStage.unexpected(token);
  }

  // `,` finishes the property in progress and waits for the next key.
  comma(token: ScriptComma) {
    this.guard("add to");
    this.settle();

    const frame = this.frame;

    if(frame.kind != "object")
      throw ScriptStage.unexpected(token);

    this.commit(frame, token);

    frame.mode = "key";
  }

  // `{` starts an object literal, which may only appear where a value is expected.
  open(token: ScriptOpenBrace) {
    this.guard("add to");

    if(this.frame.mode != "operand")
      throw ScriptStage.unexpected(token);

    this.stack.push({
      kind: "object",
      mode: "key",
      key: null,
      value: null,
      pending: [],
      properties: [],
      start: token.start,
    });
  }

  // A reserved word is fine as a name — an object key or the property after a `.` —
  // but not as a value on its own.
  keyword(token: ScriptKeyword) {
    this.guard("add to");

    const mode = this.frame.mode;

    if(mode != "key" && mode != "property")
      throw new Error(`"${token.name}" is a reserved word and can't be used here (at ${token.start}).`);

    this.operand({
      ...token,
      type: "identifier",
    });
  }

  // `.` after a finished value: the next name is a property of that value.
  member(token: ScriptDot) {
    this.guard("add to");

    const frame = this.frame;

    if(frame.mode != "operator")
      throw ScriptStage.unexpected(token);

    frame.mode = "property";
  }

  // An operator's kind depends on where it appears. Where a value should start, only a prefix
  // operator fits. After a finished value, it's binary or an assignment: pending operations that bind
  // at least as tightly are folded first, then the value waits as the left operand (or target).
  operator(token: ScriptOperator) {
    this.guard("add to");

    const frame = this.frame;
    const { symbol } = token;

    if(frame.mode == "operand") {
      if(!isScriptOperator("prefix", symbol))
        throw ScriptStage.unexpected(token);

      // The frame keeps expecting an operand; the prefix is applied once that operand is finished.
      frame.pending.push({
        kind: "prefix",
        operator: symbol,
        precedence: scriptOperatorPrecedence("prefix", symbol),
        start: token.start,
      });

      return;
    }

    if(frame.mode != "operator" || !frame.value)
      throw ScriptStage.unexpected(token);

    if(isScriptOperator("assignment", symbol)) {
      const precedence = scriptOperatorPrecedence("assignment", symbol);

      // Right to left: an earlier assignment at the same level keeps waiting, so `a = b = c` is `a = (b = c)`.
      this.reduce(frame, precedence + 1);

      const target = frame.value;

      if(target.type != "identifier" && target.type != "member")
        throw new Error(`Can't assign to "${target.source}" (at ${target.start}).`);

      frame.pending.push({
        kind: "assignment",
        operator: symbol,
        precedence,
        target,
      });
    } else if(isScriptOperator("binary", symbol)) {
      const precedence = scriptOperatorPrecedence("binary", symbol);

      // Left to right: an earlier operator at the same level is folded first, so `a === b === c` is `(a === b) === c`.
      this.reduce(frame, precedence);

      frame.pending.push({
        kind: "binary",
        operator: symbol,
        precedence,
        left: frame.value,
      });
    } else
      throw ScriptStage.unexpected(token);

    frame.value = null;
    frame.mode = "operand";
  }

  // `?` turns the finished value before it into a conditional's test. The conditional gets its own
  // frame for the branches, and the frame below waits for the finished conditional as its value.
  question(token: ScriptQuestion) {
    this.guard("add to");

    const frame = this.frame;

    if(frame.mode != "operator" || !frame.value)
      throw ScriptStage.unexpected(token);

    // `?` binds looser than every binary and prefix operator, so all of those become the test. An
    // assignment before it keeps waiting: in `a = b ? c : d`, the whole conditional is assigned.
    this.reduce(frame, CONDITIONAL_PRECEDENCE + 1);

    this.stack.push({
      kind: "conditional",
      mode: "operand",
      value: null,
      pending: [],
      test: frame.value,
      consequent: null,
      start: token.start,
    });

    frame.value = null;
    frame.mode = "operand";
  }

  // An identifier or string is a key when an object expects one, a property name after a `.`,
  // and a value otherwise.
  operand(node: ScriptIdentifier | ScriptString) {
    this.guard("add to");

    const frame = this.frame;

    if(frame.mode == "property") {
      if(node.type != "identifier" || !frame.value)
        throw ScriptStage.unexpected(node);

      // Wrap the value the `.` followed; the frame stays in "operator" for further chaining.
      frame.value = {
        type: "member",
        object: frame.value,
        property: node,
        source: this.source.slice(frame.value.start, node.end),
        start: frame.value.start,
        end: node.end,
      };
      frame.mode = "operator";

      return;
    }

    if(frame.kind == "object" && frame.mode == "key") {
      frame.key = node;
      frame.mode = "colon";

      return;
    }

    this.place(node);
  }

  terminate(token: ScriptTerminator) {
    this.guard("add to");

    if(this.terminator)
      throw ScriptStage.unexpected(token);

    this.finish(token.start);

    this.terminator = token;
  }

  protected conclude() {
    const position = this.terminator?.start ?? this.source.length;

    this.finish(position);

    const node = this.root.value;

    if(!node)
      throw new Error(`Expected an expression at ${position}.`);

    const end = this.terminator?.end ?? node.end;

    return {
      node,
      terminator: this.terminator,
      source: this.source.slice(this.start, end),
      start: this.start,
      end,
    };
  }

  // At the end of the value, everything opened must be finished, leaving one value in the root.
  private finish(position: number) {
    this.settle();

    const frame = this.frame;

    if(frame.kind == "object")
      throw new Error(`The "{" at ${frame.start} is never closed.`);

    if(frame.mode == "operand")
      throw new Error(`Expected an expression at ${position}.`);

    if(frame.mode == "property")
      throw new Error(`Expected a property name at ${position}.`);

    if(frame.kind == "conditional")
      throw new Error(`The "?" at ${frame.start} is missing its ":".`);

    this.reduce(frame);
  }

  // A conditional's alternate has no closing token: it ends when something arrives that it can't
  // take (`,`, `}`, another `:`, the end of the value). Each finished conditional on top of the
  // stack is closed and placed in the frame below; that frame may itself be a finished conditional.
  private settle() {
    let frame = this.frame;

    while(frame.kind == "conditional" && frame.consequent && frame.mode == "operator" && frame.value) {
      this.reduce(frame);

      const { test, consequent, value: alternate } = frame;

      this.stack.pop();

      this.place({
        type: "conditional",
        test,
        consequent,
        alternate,
        source: this.source.slice(test.start, alternate.end),
        start: test.start,
        end: alternate.end,
      });

      frame = this.frame;
    }
  }

  // Adds the property in progress to its object: `key: value`, or a shorthand `key` on its own.
  private commit(frame: ScriptObjectFrame, token: SourceSpan) {
    if(frame.mode == "operator")
      this.reduce(frame);

    const { key, value } = frame;

    if(key && frame.mode == "colon" && key.type == "identifier") {
      frame.properties.push({
        type: "property",
        key,
        value: key,
        shorthand: true,
        source: key.source,
        start: key.start,
        end: key.end,
      });
    } else if(key && frame.mode == "operator" && value) {
      frame.properties.push({
        type: "property",
        key,
        value,
        shorthand: false,
        source: this.source.slice(key.start, value.end),
        start: key.start,
        end: value.end,
      });
    } else {
      throw ScriptStage.unexpected(token);
    }

    frame.key = null;
    frame.value = null;
  }

  // Folds the frame's pending operations into its value, from the top of the stack down, while
  // they bind at least as tightly as `precedence`. Left out, it folds them all.
  private reduce(frame: ScriptFrame, precedence = 0) {
    let pending = frame.pending.at(-1);

    while(pending && frame.value && pending.precedence >= precedence) {
      frame.pending.pop();

      frame.value = this.combine(pending, frame.value);

      pending = frame.pending.at(-1);
    }
  }

  // Builds the node for a pending operation now that its right operand is finished.
  private combine(pending: ScriptPending, operand: ScriptNode): ScriptNode {
    switch(pending.kind) {
      case "assignment":
        return {
          type: "assignment",
          operator: pending.operator,
          target: pending.target,
          value: operand,
          source: this.source.slice(pending.target.start, operand.end),
          start: pending.target.start,
          end: operand.end,
        };
      case "binary":
        return {
          type: "binary",
          operator: pending.operator,
          left: pending.left,
          right: operand,
          source: this.source.slice(pending.left.start, operand.end),
          start: pending.left.start,
          end: operand.end,
        };
      case "prefix":
        return {
          type: "unary",
          operator: pending.operator,
          argument: operand,
          source: this.source.slice(pending.start, operand.end),
          start: pending.start,
          end: operand.end,
        };
    }
  }

  // Puts a finished value into the innermost frame.
  private place(node: ScriptNode) {
    const frame = this.frame;

    if(frame.mode != "operand")
      throw ScriptStage.unexpected(node);

    frame.value = node;
    frame.mode = "operator";
  }
}
