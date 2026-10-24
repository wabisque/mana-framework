import {
  CONDITIONAL_PRECEDENCE,
  isScriptExpression,
  isScriptOperator,
  isScriptValueKeyword,
  resolveScriptValueKeyword,
  RIGHT_TO_LEFT,
  scriptOperatorPrecedence,
} from "#internal/script";
import type { ScriptPrefixOperator } from "#internal/script";
import type {
  ScriptArrayFrame,
  ScriptArrow,
  ScriptBody,
  ScriptCallFrame,
  ScriptCloseBrace,
  ScriptCloseBracket,
  ScriptCloseParenthesis,
  ScriptColon,
  ScriptComma,
  ScriptDeclarationFrame,
  ScriptDot,
  ScriptExtract,
  ScriptFrame,
  ScriptFunctionFrame,
  ScriptIdentifier,
  ScriptIfFrame,
  ScriptIteration,
  ScriptKeyword,
  ScriptNestedFrame,
  ScriptNode,
  ScriptNumber,
  ScriptObjectFrame,
  ScriptOpenBrace,
  ScriptOpenBracket,
  ScriptOpenParenthesis,
  ScriptOperator,
  ScriptOptionalChain,
  ScriptPending,
  ScriptQuestion,
  ScriptRootFrame,
  ScriptSemicolon,
  ScriptStatement,
  ScriptStatementFrame,
  ScriptString,
  ScriptSyntax,
  ScriptTerminator,
  ScriptToken,
  ScriptValue,
  SourceSpan,
} from "#parser";
import Stage from "#parser/Stage";

export default class ScriptStage extends Stage<ScriptExtract<ScriptValue>> {
  // Whether a member or call is part of an optional chain (`a?.b.c`), which can't be assigned to.
  private static chained(node: ScriptNode): boolean {
    switch(node.type) {
      case "member":
        return node.optional || ScriptStage.chained(node.object);
      case "call":
        return node.optional || ScriptStage.chained(node.callee);
      default:
        return false;
    }
  }

  private static unexpected(span: SourceSpan) {
    return new Error(`Unexpected "${span.source}" at ${span.start}.`)
  }

  private readonly root: ScriptRootFrame;
  private readonly source;
  private readonly stack: ScriptNestedFrame[];
  private readonly start;
  private optional: boolean;
  private separated: boolean;
  private readonly syntax;
  private terminator: ScriptTerminator | null;

  // The innermost open frame, or the root when nothing is open.
  private get frame(): ScriptFrame {
    return this.stack.at(-1) ?? this.root;
  }

  constructor(source: string, start: number, syntax: ScriptSyntax) {
    super();

    // m-for's value starts with its aliases (`item in …`); everything else starts with a value.
    this.root = {
      kind: "root",
      mode: syntax == "iteration" ? "alias" : "operand",
      value: null,
      pending: [],
      statements: [],
      aliases: [],
    };
    this.source = source;
    this.stack = [];
    this.start = start;
    this.optional = false;
    this.separated = false;
    this.syntax = syntax;
    this.terminator = null;
  }

  // An `if` whose consequent is finished waits for the next token: `else` continues it, and anything
  // else ends it before that token is handled (an `if` in a finished alternate ends with it).
  anticipate(token: ScriptToken) {
    this.guard("add to");

    for(let frame = this.frame; frame.kind == "if" && frame.phase == "else"; frame = this.frame) {
      if(token.type == "keyword" && token.name == "else")
        return;

      this.closeIf(frame, null, token.start);
    }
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

  // `}` closes the innermost block, object or function body, and places the finished node: a block as a
  // statement, the others as values. Statements left open inside (`{ return a }`) end first.
  close(token: ScriptCloseBrace) {
    this.guard("add to");
    this.settle();
    this.closeStatements(token.start);

    const frame = this.frame;

    if(frame.kind == "block") {
      this.endStatement(frame, token.start);
      this.stack.pop();

      this.placeStatement({
        type: "block",
        statements: frame.statements,
        source: this.source.slice(frame.start, token.end),
        start: frame.start,
        end: token.end,
      });

      return;
    }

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
        ? { type: "arrowFunction", parameters, body, source, start, end: token.end }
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

    if((frame.kind == "function" || frame.kind == "root") && frame.mode == "separator") {
      frame.mode = "parameter";

      return;
    }

    if(frame.kind == "call") {
      this.argument(frame, token);

      return;
    }

    if(frame.kind == "array") {
      this.element(frame, token);

      return;
    }

    if(frame.kind == "declaration") {
      this.declarator(frame, token.start);

      return;
    }

    if(frame.kind != "object")
      throw ScriptStage.unexpected(token);

    this.commit(frame, token);

    frame.mode = "key";
  }

  // `{` starts a function's body after its parameters, and a block where a statement starts (as in
  // JavaScript, so an object literal there needs brackets). Anywhere else, it starts an object literal,
  // which may only appear where a value is expected.
  open(token: ScriptOpenBrace) {
    this.guard("add to");

    const frame = this.frame;

    if(frame.kind == "function" && frame.mode == "brace") {
      frame.bodyStart = token.start;
      frame.mode = "operand";

      return;
    }

    if(this.holdsStatements(frame) && this.idle(frame)) {
      this.stack.push({
        kind: "block",
        mode: "operand",
        value: null,
        pending: [],
        statements: [],
        start: token.start,
      });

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
  // `true`, `false` and `null` are values wherever a value can start, and `typeof` is a prefix operator.
  // Where a statement starts, `if`, `return`, `let` and `const` start one; `else` continues an `if`.
  keyword(token: ScriptKeyword) {
    this.guard("add to");

    const frame = this.frame;
    const mode = frame.mode;

    // `item in list`: the list follows.
    if(frame.kind == "root" && mode == "in" && token.name == "in") {
      frame.mode = "operand";

      return;
    }

    if(token.name == "else") {
      if(frame.kind != "if" || frame.phase != "else")
        throw ScriptStage.unexpected(token);

      frame.phase = "alternate";
      frame.mode = "operand";

      return;
    }

    if(this.holdsStatements(frame) && this.idle(frame) && this.statement(frame, token))
      return;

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

    if(mode == "operand" && isScriptOperator("prefix", token.name)) {
      this.prefix(token.name, token.start);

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

  // A number is a value wherever a value can start.
  number(token: ScriptNumber) {
    this.guard("add to");

    if(this.frame.mode != "operand")
      throw ScriptStage.unexpected(token);

    this.place({
      type: "literal",
      value: token.value,
      source: token.source,
      start: token.start,
      end: token.end,
    });
  }

  // `?.` after a finished value: what follows (a name, a call's `(` or a `[`) is skipped, along with the
  // rest of the chain, when the value is null or undefined.
  optionalChain(token: ScriptOptionalChain) {
    this.guard("add to");

    const frame = this.frame;

    if(frame.mode != "operator" || !frame.value)
      throw ScriptStage.unexpected(token);

    frame.mode = "property";
    this.optional = true;
  }

  // `[` starts an array literal where a value starts, and a computed member after a finished value
  // (`a[b]`, or `a?.[b]` after `?.`). Like `.` and calls, a member takes the bare value before it, and
  // the frame waits for the finished member as its value.
  openBracket(token: ScriptOpenBracket) {
    this.guard("add to");

    const frame = this.frame;

    if(frame.mode == "operand") {
      this.stack.push({
        kind: "array",
        mode: "operand",
        value: null,
        pending: [],
        elements: [],
        start: token.start,
      });

      return;
    }

    const optional = frame.mode == "property" && this.optional;

    if((frame.mode != "operator" && !optional) || !frame.value)
      throw ScriptStage.unexpected(token);

    this.stack.push({
      kind: "index",
      mode: "operand",
      value: null,
      pending: [],
      object: frame.value,
      optional,
      start: token.start,
    });

    this.optional = false;
    frame.value = null;
    frame.mode = "operand";
  }

  // `]` closes an array literal (a trailing comma is fine) or a computed member's expression.
  closeBracket(token: ScriptCloseBracket) {
    this.guard("add to");
    this.settle();

    const frame = this.frame;

    if(frame.kind == "array") {
      // Nothing after `[` or after a trailing comma means there's no element to add.
      if(frame.mode != "operand" || frame.pending.length)
        this.element(frame, token);

      this.stack.pop();

      this.place({
        type: "array",
        elements: frame.elements,
        source: this.source.slice(frame.start, token.end),
        start: frame.start,
        end: token.end,
      });

      return;
    }

    if(frame.kind != "index")
      throw ScriptStage.unexpected(token);

    if(frame.mode != "operator" || !frame.value)
      throw new Error(`Expected an expression at ${token.start}.`);

    this.reduce(frame);

    const { object, optional, value: property } = frame;

    this.stack.pop();

    this.place({
      type: "member",
      computed: true,
      optional,
      object,
      property,
      source: this.source.slice(object.start, token.end),
      start: object.start,
      end: token.end,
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

    // `let a = …`: the `=` after a declared name starts its value.
    if(frame.kind == "declaration" && frame.mode == "separator" && symbol == "=") {
      frame.mode = "operand";

      return;
    }

    if(frame.mode == "operand") {
      if(!isScriptOperator("prefix", symbol))
        throw ScriptStage.unexpected(token);

      this.prefix(symbol, token.start);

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

      if(ScriptStage.chained(target))
        throw new Error(`Can't assign to an optional chain, "${target.source}" (at ${target.start}).`);

      frame.pending.push({
        kind: "assignment",
        operator: symbol,
        precedence,
        target,
      });
    } else if(isScriptOperator("binary", symbol)) {
      const precedence = scriptOperatorPrecedence("binary", symbol);

      // JavaScript refuses `-a ** b`: it can't tell whether the `-` or the `**` comes first.
      if(symbol == "**" && frame.pending.at(-1)?.kind == "prefix")
        throw new Error(`The operand before "**" at ${token.start} needs brackets when it starts with a prefix operator.`);

      // Left to right: an earlier operator at the same level is folded first, so `a === b === c` is
      // `(a === b) === c`. Right to left (`**`): it keeps waiting, so `a ** b ** c` is `a ** (b ** c)`.
      this.reduce(frame, RIGHT_TO_LEFT.has(symbol) ? precedence + 1 : precedence);

      frame.pending.push({
        kind: "binary",
        operator: symbol,
        precedence,
        left: frame.value,
      });
    } else if(isScriptOperator("logical", symbol)) {
      const precedence = scriptOperatorPrecedence("logical", symbol);

      this.reduce(frame, precedence);

      frame.pending.push({
        kind: "logical",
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

    // m-for's `(item, index) in …`: the aliases follow.
    if(frame.kind == "root" && frame.mode == "alias") {
      frame.mode = "parameter";

      return;
    }

    // `if (`: the test follows.
    if(frame.kind == "if" && frame.mode == "parenthesis") {
      frame.mode = "operand";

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

    const optional = frame.mode == "property" && this.optional;

    if((frame.mode != "operator" && !optional) || !frame.value)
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
      optional,
      start: token.start,
    });

    this.optional = false;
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

    // The end of m-for's aliases: `in` or `of` comes next.
    if(header.kind == "root" && (header.mode == "parameter" || header.mode == "separator")) {
      if(!header.aliases.length)
        throw new Error(`Expected a name at ${token.start}.`);

      header.mode = "in";

      return;
    }

    this.settle();

    const frame = this.frame;

    // `if (test)`: the consequent follows.
    if(frame.kind == "if" && frame.phase == "test") {
      if(frame.mode != "operator" || !frame.value)
        throw new Error(`Expected an expression at ${token.start}.`);

      this.reduce(frame);

      frame.test = frame.value;
      frame.value = null;
      frame.phase = "consequent";
      frame.mode = "operand";

      return;
    }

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
      optional: frame.optional,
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

    // m-for's aliases: one name, or up to three in brackets; then `of` (a name, not a keyword) works like `in`.
    if(frame.kind == "root" && (frame.mode == "alias" || frame.mode == "parameter")) {
      if(node.type != "identifier")
        throw ScriptStage.unexpected(node);

      if(frame.aliases.some(alias => alias.name == node.name))
        throw new Error(`"${node.name}" is already a name in this m-for (at ${node.start}).`);

      if(frame.aliases.length == 3)
        throw new Error(`m-for takes at most three names: value, key and index (at ${node.start}).`);

      frame.aliases.push(node);
      frame.mode = frame.mode == "alias" ? "in" : "separator";

      return;
    }

    if(frame.kind == "root" && frame.mode == "in") {
      if(node.type != "identifier" || node.name != "of")
        throw new Error(`Expected "in" or "of" at ${node.start}.`);

      frame.mode = "operand";

      return;
    }

    // In a declaration, a name is what's declared.
    if(frame.kind == "declaration" && frame.mode == "name") {
      if(node.type != "identifier")
        throw ScriptStage.unexpected(node);

      frame.name = node;
      frame.mode = "separator";

      return;
    }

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

      // Wrap the value the `.` (or `?.`) followed; the frame stays in "operator" for further chaining.
      frame.value = {
        type: "member",
        computed: false,
        optional: this.optional,
        object: frame.value,
        property: node,
        source: this.source.slice(frame.value.start, node.end),
        start: frame.value.start,
        end: node.end,
      };
      frame.mode = "operator";
      this.optional = false;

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

    if(frame.kind == "root" && this.syntax == "body")
      this.separated = true;

    // A `return` or declaration in progress ends here.
    if(this.closeStatement(token.start))
      return;

    // Statements live in body code's root, function bodies, blocks and an `if`'s branches; anywhere else
    // `;` doesn't belong. `if (a);` has an empty consequent.
    if(frame.kind == "if" && (frame.phase == "consequent" || frame.phase == "alternate") && !frame.value && !frame.pending.length) {
      this.placeStatement({ type: "block", statements: [], source: ";", start: token.start, end: token.end });

      return;
    }

    if(!this.holdsStatements(frame))
      throw ScriptStage.unexpected(token);

    this.endStatement(frame, token.start);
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

    if(this.syntax == "iteration" && this.root.mode != "operand" && this.root.mode != "operator")
      throw new Error(`m-for needs "item in list" (at ${position}).`);

    this.finish(position);

    const node = this.syntax == "body"
      ? this.expressionOrBody(position)
      : this.syntax == "iteration"
        ? this.iteration()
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

  // m-for's `aliases in iterable`, once the iterable is finished.
  private iteration(): ScriptIteration | null {
    const { aliases, value: iterable } = this.root;
    const [first] = aliases;

    if(!first || !iterable)
      return null;

    return {
      type: "iteration",
      aliases,
      iterable,
      source: this.source.slice(first.start, iterable.end),
      start: first.start,
      end: iterable.end,
    };
  }

  // Body code that's really a single expression (one expression statement, no `;`) is that expression;
  // anything else is a body.
  private expressionOrBody(end: number): ScriptBody | ScriptNode {
    const body = this.body(end);
    const [statement] = body.statements;

    if(statement && !this.separated && body.statements.length == 1 && isScriptExpression(statement))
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

  // Ends the expression statement in progress: it must be finished, or empty (which leaves nothing
  // behind). The finished expression joins the frame's statements (in an `if`, it's the branch), and the
  // frame starts the next one.
  private endStatement(frame: ScriptStatementFrame, position: number) {
    if(frame.mode == "operand" && frame.pending.length)
      throw new Error(`Expected an expression at ${position}.`);

    if(frame.mode == "property")
      throw new Error(`Expected a property name at ${position}.`);

    this.reduce(frame);

    const { value } = frame;

    frame.value = null;
    frame.mode = "operand";

    if(!value)
      return;

    if(frame.kind == "if")
      this.placeStatement(value);
    else
      frame.statements.push(value);
  }

  // At the end of the value, everything opened must be finished, leaving one value in the root.
  private finish(position: number) {
    this.settle();
    this.closeStatements(position);

    const frame = this.frame;

    if(frame.kind == "object" || frame.kind == "block")
      throw new Error(`The "{" at ${frame.start} is never closed.`);

    if(frame.kind == "function" && !frame.concise)
      throw new Error(`The function at ${frame.start} is never closed.`);

    if(frame.kind == "call" || frame.kind == "group")
      throw new Error(`The "(" at ${frame.start} is never closed.`);

    if(frame.kind == "array" || frame.kind == "index")
      throw new Error(`The "[" at ${frame.start} is never closed.`);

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
          type: "arrowFunction",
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

  // Whether the frame holds statements: body code's root, a function body, a block, or an `if` reading a
  // branch.
  private holdsStatements(frame: ScriptFrame): frame is ScriptStatementFrame {
    switch(frame.kind) {
      case "root":
        return this.syntax == "body";
      case "function":
        return frame.bodyStart != null;
      case "block":
        return true;
      case "if":
        return frame.phase == "consequent" || frame.phase == "alternate";
      default:
        return false;
    }
  }

  // Whether a frame that holds statements is between them, with nothing in progress: a statement can start.
  private idle(frame: ScriptStatementFrame) {
    return frame.mode == "operand" && !frame.value && !frame.pending.length;
  }

  // Starts the statement a keyword begins, if it begins one: `if`, `return`, `let` or `const`.
  private statement(frame: ScriptStatementFrame, token: ScriptKeyword) {
    switch(token.name) {
      case "if":
        this.stack.push({
          kind: "if",
          phase: "test",
          mode: "parenthesis",
          value: null,
          pending: [],
          test: null,
          consequent: null,
          start: token.start,
        });

        return true;
      case "return":
        this.stack.push({
          kind: "return",
          mode: "operand",
          value: null,
          pending: [],
          start: token.start,
        });

        return true;
      case "let":
      case "const":
        // As in JavaScript: a declaration as an `if`'s whole branch would have nothing to belong to.
        if(frame.kind == "if")
          throw new Error(`A declaration can't be an "if" branch on its own; put it in a block (at ${token.start}).`);

        this.stack.push({
          kind: "declaration",
          declaration: token.name,
          mode: "name",
          value: null,
          pending: [],
          name: null,
          declarators: [],
          start: token.start,
        });

        return true;
      default:
        return false;
    }
  }

  // A finished statement goes into the innermost frame. An `if` reading its consequent takes it and
  // waits to see whether `else` follows; reading its alternate, it takes it and is finished too.
  private placeStatement(statement: ScriptStatement) {
    const frame = this.frame;

    if(frame.kind == "if" && frame.phase == "consequent") {
      frame.consequent = statement;
      frame.phase = "else";

      return;
    }

    if(frame.kind == "if" && frame.phase == "alternate") {
      this.closeIf(frame, statement, statement.end);

      return;
    }

    if(!this.holdsStatements(frame) || frame.kind == "if")
      throw ScriptStage.unexpected(statement);

    frame.statements.push(statement);
  }

  // Finishes an `if` (with its alternate, if any) and places it as a statement.
  private closeIf(frame: ScriptIfFrame, alternate: ScriptStatement | null, position: number) {
    const { consequent, start, test } = frame;

    if(!test || !consequent)
      throw new Error(`Expected a statement at ${position}.`);

    const end = (alternate ?? consequent).end;

    this.stack.pop();

    this.placeStatement({
      type: "if",
      test,
      consequent,
      alternate,
      source: this.source.slice(start, end),
      start,
      end,
    });
  }

  // `;` ends the `return` or declaration in progress, which becomes a statement.
  private closeStatement(position: number) {
    const frame = this.frame;

    if(frame.kind == "return") {
      if(frame.mode == "operand" && frame.pending.length)
        throw new Error(`Expected an expression at ${position}.`);

      if(frame.mode == "property")
        throw new Error(`Expected a property name at ${position}.`);

      this.reduce(frame);
      this.stack.pop();

      const end = frame.value?.end ?? frame.start + "return".length;

      this.placeStatement({
        type: "return",
        argument: frame.value,
        source: this.source.slice(frame.start, end),
        start: frame.start,
        end,
      });

      return true;
    }

    if(frame.kind == "declaration") {
      this.declarator(frame, position);
      this.stack.pop();

      const end = frame.declarators.at(-1)?.end ?? frame.start;

      this.placeStatement({
        type: "declaration",
        kind: frame.declaration,
        declarators: frame.declarators,
        source: this.source.slice(frame.start, end),
        start: frame.start,
        end,
      });

      return true;
    }

    return false;
  }

  // `}` and the end of the value finish every statement still open on top: a `return` or declaration,
  // an `if` branch that's an expression without its `;`, and an `if` waiting for an `else`.
  private closeStatements(position: number) {
    for(let frame = this.frame; ; frame = this.frame) {
      if(this.closeStatement(position))
        continue;

      if(frame.kind != "if")
        return;

      if(frame.phase == "else")
        this.closeIf(frame, null, position);
      else if(frame.phase == "test")
        throw new Error(`The "if" at ${frame.start} is missing its ${frame.mode == "parenthesis" ? "condition" : '")"'}.`);
      else if(!frame.value && !frame.pending.length)
        throw new Error(`Expected a statement at ${position}.`);
      else
        this.endStatement(frame, position);
    }
  }

  // Adds the declarator in progress (`name`, or `name = value`) to its declaration.
  private declarator(frame: ScriptDeclarationFrame, position: number) {
    const { name } = frame;

    if(!name || frame.mode == "name")
      throw new Error(`Expected a name at ${position}.`);

    if(frame.mode == "operand" || frame.mode == "property")
      throw new Error(`Expected an expression at ${position}.`);

    this.reduce(frame);

    const init = frame.mode == "operator" ? frame.value : null;

    if(frame.declaration == "const" && !init)
      throw new Error(`"const ${name.name}" needs a value (at ${name.start}).`);

    const end = init?.end ?? name.end;

    frame.declarators.push({
      type: "declarator",
      name,
      init,
      source: this.source.slice(name.start, end),
      start: name.start,
      end,
    });

    frame.name = null;
    frame.value = null;
    frame.mode = "name";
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

  // Adds the element in progress to its array. It must be a finished expression: `[a, , b]` leaves a hole,
  // which isn't supported.
  private element(frame: ScriptArrayFrame, token: SourceSpan) {
    if(frame.mode != "operator" || !frame.value)
      throw frame.mode == "operand" && !frame.pending.length
        ? new Error(`Empty array slots aren't supported (at ${token.start}).`)
        : ScriptStage.unexpected(token);

    this.reduce(frame);

    if(frame.value)
      frame.elements.push(frame.value);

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
      // JavaScript refuses `??` next to `&&` or `||` without brackets, since it's unclear which comes first.
      case "logical": {
        const mixed = [pending.left, operand]
          .some(side => side.type == "logical" && (side.operator == "??") != (pending.operator == "??"));

        if(mixed)
          throw new Error(`"??" can't be mixed with "&&" or "||" without brackets (at ${pending.left.start}).`);

        return {
          type: "logical",
          operator: pending.operator,
          left: pending.left,
          right: operand,
          source: this.source.slice(pending.left.start, operand.end),
          start: pending.left.start,
          end: operand.end,
        };
      }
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

  // A prefix operator where a value should start: the frame keeps expecting an operand, and the prefix is
  // applied once that operand is finished.
  private prefix(symbol: ScriptPrefixOperator, start: number) {
    this.frame.pending.push({
      kind: "prefix",
      operator: symbol,
      precedence: scriptOperatorPrecedence("prefix", symbol),
      start,
    });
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
