import type {
  ScriptArrow,
  ScriptBody,
  ScriptCallFrame,
  ScriptCloseBrace,
  ScriptCloseParenthesis,
  ScriptColon,
  ScriptComma,
  ScriptDot,
  ScriptExtract,
  ScriptFrame,
  ScriptFunctionFrame,
  ScriptIdentifier,
  ScriptKeyword,
  ScriptNestedFrame,
  ScriptNode,
  ScriptObjectFrame,
  ScriptOpenBrace,
  ScriptOpenParenthesis,
  ScriptOperator,
  ScriptPending,
  ScriptQuestion,
  ScriptRootFrame,
  ScriptSemicolon,
  ScriptString,
  ScriptSyntax,
  ScriptTerminator,
  SourceSpan,
} from "#parser";
import Stage from "#parser/Stage";
import {
  CONDITIONAL_PRECEDENCE,
  isScriptOperator,
  isScriptValueKeyword,
  resolveScriptValueKeyword,
  scriptOperatorPrecedence,
} from "#utilities/script";

export default class ScriptStage extends Stage<ScriptExtract<ScriptBody | ScriptNode>> {
  private static unexpected(span: SourceSpan) {
    return new Error(`Unexpected "${span.source}" at ${span.start}.`)
  }

  private readonly root: ScriptRootFrame;
  private readonly source;
  private readonly stack: ScriptNestedFrame[];
  private readonly start;
  private separated: boolean;
  private readonly syntax;
  private terminator: ScriptTerminator | null;

  // The innermost open frame, or the root when nothing is open.
  private get frame(): ScriptFrame {
    return this.stack.at(-1) ?? this.root;
  }

  constructor(source: string, start: number, syntax: ScriptSyntax) {
    super();

    this.root = {
      kind: "root",
      mode: "operand",
      value: null,
      pending: [],
      statements: [],
    };
    this.source = source;
    this.stack = [];
    this.start = start;
    this.separated = false;
    this.syntax = syntax;
    this.terminator = null;
  }

  // `=>` ends an arrow function's header: after its `(…)`, or after a lone name (`e => …`).
  arrow(token: ScriptArrow) {
    this.guard("add to");

    const frame = this.frame;

    if(frame.kind == "function" && frame.arrow && frame.mode == "arrow") {
      this.startArrowBody(frame, token);

      return;
    }

    // `e => …`: the name before it is the only parameter. Only an assignment may be waiting around it,
    // as in `f = e => …`; anything binding tighter (`a + e => …`) isn't valid.
    const waiting = frame.pending.at(-1);

    if(frame.mode != "operator" || frame.value?.type != "identifier" || (waiting && waiting.kind != "assignment"))
      throw ScriptStage.unexpected(token);

    const arrow: ScriptFunctionFrame = {
      kind: "function",
      arrow: true,
      concise: false,
      mode: "arrow",
      value: null,
      pending: [],
      name: null,
      parameters: [frame.value],
      statements: [],
      bodyStart: null,
      start: frame.value.start,
    };

    // As with `?`, the frame below waits for the finished function as its value.
    frame.value = null;
    frame.mode = "operand";

    this.stack.push(arrow);
    this.startArrowBody(arrow, token);
  }

  // `}` closes the innermost object or function body, and places the finished node as a value.
  close(token: ScriptCloseBrace) {
    this.guard("add to");
    this.settle();

    const frame = this.frame;

    if(frame.kind == "function" && frame.bodyStart != null) {
      const { bodyStart, name, parameters, start, statements } = frame;
      const source = this.source.slice(start, token.end);
      const body: ScriptBody = {
        type: "body",
        statements,
        source: this.source.slice(bodyStart, token.end),
        start: bodyStart,
        end: token.end,
      };

      this.endStatement(frame, token.start);
      this.stack.pop();

      this.place(frame.arrow
        ? { type: "arrow_function", parameters, body, source, start, end: token.end }
        : { type: "function", name, parameters, body, source, start, end: token.end });

      return;
    }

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

  // `,` separates a function's parameters, or finishes an object property and waits for the next key.
  comma(token: ScriptComma) {
    this.guard("add to");
    this.settle();

    const frame = this.frame;

    if(frame.kind == "function" && frame.mode == "separator") {
      frame.mode = "parameter";

      return;
    }

    if(frame.kind == "call") {
      this.argument(frame, token);

      return;
    }

    if(frame.kind != "object")
      throw ScriptStage.unexpected(token);

    this.commit(frame, token);

    frame.mode = "key";
  }

  // `{` starts a function's body after its parameters. Anywhere else, it starts an object literal, which
  // may only appear where a value is expected.
  open(token: ScriptOpenBrace) {
    this.guard("add to");

    const frame = this.frame;

    if(frame.kind == "function" && frame.mode == "brace") {
      frame.bodyStart = token.start;
      frame.mode = "operand";

      return;
    }

    if(frame.mode != "operand")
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
  // `true`, `false` and `null` are values wherever a value can start.
  keyword(token: ScriptKeyword) {
    this.guard("add to");

    const mode = this.frame.mode;

    if(mode == "key" || mode == "property") {
      this.operand({
        ...token,
        type: "identifier",
      });

      return;
    }

    // `function` starts a function expression: its header and body are read in a frame of its own.
    if(mode == "operand" && token.name == "function") {
      this.stack.push({
        kind: "function",
        arrow: false,
        concise: false,
        mode: "name",
        value: null,
        pending: [],
        name: null,
        parameters: [],
        statements: [],
        bodyStart: null,
        start: token.start,
      });

      return;
    }

    if(mode == "operand" && isScriptValueKeyword(token.name)) {
      this.place({
        type: "literal",
        value: resolveScriptValueKeyword(token.name),
        source: token.source,
        start: token.start,
        end: token.end,
      });

      return;
    }

    throw new Error(`"${token.name}" is a reserved word and can't be used here (at ${token.start}).`);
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

  // `(` means one of four things, by position: a function's parameter list (in its header), a call (after
  // a finished value), and where a value starts, an arrow function's parameters or a group. Those last
  // two read the same until after the `)`, so the lexer has looked ahead and says which (`token.arrow`).
  openParenthesis(token: ScriptOpenParenthesis) {
    this.guard("add to");

    const frame = this.frame;

    if(frame.kind == "function" && (frame.mode == "name" || frame.mode == "parenthesis")) {
      frame.mode = "parameter";

      return;
    }

    if(frame.mode == "operand") {
      this.stack.push(token.arrow
        ? {
          kind: "function",
          arrow: true,
          concise: false,
          mode: "parameter",
          value: null,
          pending: [],
          name: null,
          parameters: [],
          statements: [],
          bodyStart: null,
          start: token.start,
        }
        : {
          kind: "group",
          mode: "operand",
          value: null,
          pending: [],
          start: token.start,
        });

      return;
    }

    if(frame.mode != "operator" || !frame.value)
      throw ScriptStage.unexpected(token);

    // Like `.`, a call takes the bare value before it, without folding anything pending: so `!f()`
    // is `!(f())` and `a + f()` is `a + (f())`. The frame waits for the finished call as its value.
    this.stack.push({
      kind: "call",
      mode: "operand",
      value: null,
      pending: [],
      callee: frame.value,
      arguments: [],
      start: token.start,
    });

    frame.value = null;
    frame.mode = "operand";
  }

  // `)` closes a function's parameter list (its body's `{` comes next) or a call's arguments.
  // A trailing comma is fine in both.
  closeParenthesis(token: ScriptCloseParenthesis) {
    this.guard("add to");

    const header = this.frame;

    if(header.kind == "function" && (header.mode == "parameter" || header.mode == "separator")) {
      header.mode = header.arrow ? "arrow" : "brace";

      return;
    }

    this.settle();

    const frame = this.frame;

    if(frame.kind == "group") {
      if(frame.mode != "operator" || !frame.value)
        throw new Error(`Expected an expression at ${token.start}.`);

      this.reduce(frame);

      const expression = frame.value;

      this.stack.pop();

      this.place({
        type: "group",
        expression,
        source: this.source.slice(frame.start, token.end),
        start: frame.start,
        end: token.end,
      });

      return;
    }

    if(frame.kind != "call")
      throw ScriptStage.unexpected(token);

    // Nothing after `(` or after a trailing comma means there's no argument to add.
    if(frame.mode != "operand" || frame.pending.length)
      this.argument(frame, token);

    this.stack.pop();

    this.place({
      type: "call",
      callee: frame.callee,
      arguments: frame.arguments,
      source: this.source.slice(frame.callee.start, token.end),
      start: frame.callee.start,
      end: token.end,
    });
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

    // In a function's header, a name is the function's own name or a parameter.
    if(frame.kind == "function" && (frame.mode == "name" || frame.mode == "parameter")) {
      if(node.type != "identifier")
        throw ScriptStage.unexpected(node);

      if(frame.mode == "name") {
        frame.name = node;
        frame.mode = "parenthesis";
      } else {
        frame.parameters.push(node);
        frame.mode = "separator";
      }

      return;
    }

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

  // `;` ends a statement in body code. The statement must be complete, with nothing left open; an empty
  // one (`;;`) is fine and leaves nothing behind. In a plain expression, `;` doesn't belong.
  semicolon(token: ScriptSemicolon) {
    this.guard("add to");
    this.settle();

    const frame = this.frame;

    if(frame.kind == "conditional")
      throw frame.mode == "operand"
        ? new Error(`Expected an expression at ${token.start}.`)
        : new Error(`The "?" at ${frame.start} is missing its ":".`);

    // Statements live in body code's root and in function bodies; anywhere else `;` doesn't belong.
    const inRoot = frame.kind == "root" && this.syntax == "body";
    const inFunction = frame.kind == "function" && frame.bodyStart != null;

    if(!inRoot && !inFunction)
      throw ScriptStage.unexpected(token);

    this.endStatement(frame, token.start);

    if(inRoot)
      this.separated = true;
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

    const node = this.syntax == "body"
      ? this.expressionOrBody(position)
      : this.root.value;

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

  // Body code that's really a single expression (one statement, no `;`) is that expression;
  // anything else is a body.
  private expressionOrBody(end: number): ScriptBody | ScriptNode {
    const body = this.body(end);
    const [statement] = body.statements;

    if(statement && !this.separated && body.statements.length == 1)
      return statement;

    return body;
  }

  // The finished body: every statement so far, plus the one still in the root (if any).
  // Its span is the whole value, up to the terminator.
  private body(end: number): ScriptBody {
    this.endStatement(this.root, end);

    return {
      type: "body",
      statements: this.root.statements,
      source: this.source.slice(this.start, end),
      start: this.start,
      end,
    };
  }

  // Ends the statement in progress: its expression must be finished, or empty (which leaves nothing
  // behind). The finished expression joins the frame's statements, and the frame starts the next one.
  private endStatement(frame: ScriptFunctionFrame | ScriptRootFrame, position: number) {
    if(frame.mode == "operand" && frame.pending.length)
      throw new Error(`Expected an expression at ${position}.`);

    if(frame.mode == "property")
      throw new Error(`Expected a property name at ${position}.`);

    this.reduce(frame);

    if(frame.value)
      frame.statements.push(frame.value);

    frame.value = null;
    frame.mode = "operand";
  }

  // At the end of the value, everything opened must be finished, leaving one value in the root.
  private finish(position: number) {
    this.settle();

    const frame = this.frame;

    if(frame.kind == "object")
      throw new Error(`The "{" at ${frame.start} is never closed.`);

    if(frame.kind == "function" && !frame.concise)
      throw new Error(`The function at ${frame.start} is never closed.`);

    if(frame.kind == "call" || frame.kind == "group")
      throw new Error(`The "(" at ${frame.start} is never closed.`);

    // In body code, a root with nothing in it is just an empty statement.
    const empty = this.syntax == "body" && frame.kind == "root" && !frame.pending.length;

    if(frame.mode == "operand" && !empty)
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
  // An arrow function with an expression body closes the same way.
  private settle() {
    for(let frame = this.frame; ; frame = this.frame) {
      if(frame.kind == "conditional" && frame.consequent && frame.mode == "operator" && frame.value) {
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
      } else if(frame.kind == "function" && frame.concise && frame.mode == "operator" && frame.value) {
        this.reduce(frame);

        const { parameters, start, value: body } = frame;

        this.stack.pop();

        this.place({
          type: "arrow_function",
          parameters,
          body,
          source: this.source.slice(start, body.end),
          start,
          end: body.end,
        });
      } else {
        return;
      }
    }
  }

  // After an arrow function's `=>`: a `{` (which the lexer has seen ahead) makes the body a block, read
  // as for `function`; anything else is an expression body, which closes like a conditional's alternate.
  private startArrowBody(frame: ScriptFunctionFrame, token: ScriptArrow) {
    if(token.block) {
      frame.mode = "brace";
    } else {
      frame.concise = true;
      frame.mode = "operand";
    }
  }

  // Adds the argument in progress to its call. It must be a finished expression.
  private argument(frame: ScriptCallFrame, token: SourceSpan) {
    if(frame.mode != "operator" || !frame.value)
      throw frame.mode == "operand" && frame.pending.length
        ? new Error(`Expected an expression at ${token.start}.`)
        : ScriptStage.unexpected(token);

    this.reduce(frame);

    if(frame.value)
      frame.arguments.push(frame.value);

    frame.value = null;
    frame.mode = "operand";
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
