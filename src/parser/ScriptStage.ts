import type { ScriptPrefixOperator, ScriptUpdateOperator } from "#internal/script";
import {
  CONDITIONAL_PRECEDENCE,
  isOptionalChain,
  isScriptExpression,
  isScriptOperator,
  isScriptValueKeyword,
  patternNames,
  resolveScriptValueKeyword,
  RIGHT_TO_LEFT,
  scriptOperatorPrecedence,
  SEQUENCE_PRECEDENCE,
  unexpectedToken,
  unwrapGroups,
} from "#internal/script";
import { isMember } from "#internal/shared";
import type {
  ScriptArrayFrame,
  ScriptBlock,
  ScriptArrayPattern,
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
  ScriptEllipsis,
  ScriptExtract,
  ScriptFrame,
  ScriptFunction,
  ScriptFunctionFrame,
  ScriptIdentifier,
  ScriptIfFrame,
  ScriptIteration,
  ScriptKeyword,
  ScriptLiteral,
  ScriptLoopFrame,
  ScriptNestedFrame,
  ScriptNewFrame,
  ScriptNode,
  ScriptNumber,
  ScriptObjectFrame,
  ScriptObjectKey,
  ScriptObjectPattern,
  ScriptOpenBrace,
  ScriptOpenBracket,
  ScriptOpenParenthesis,
  ScriptOperator,
  ScriptOptionalChain,
  ScriptPattern,
  ScriptPatternFrame,
  ScriptPatternTarget,
  ScriptPending,
  ScriptQuestion,
  ScriptRegex,
  ScriptReturnFrame,
  ScriptRootFrame,
  ScriptSemicolon,
  ScriptSpread,
  ScriptStatement,
  ScriptStatementFrame,
  ScriptString,
  ScriptSyntax,
  ScriptTemplate,
  ScriptTerminator,
  ScriptToken,
  ScriptTryFrame,
  ScriptUpdate,
  ScriptValue,
  SourceSpan,
} from "#parser";
import ParseError from "#parser/ParseError";
import Stage from "#parser/Stage";

export default class ScriptStage extends Stage<ScriptExtract<ScriptValue>> {

  private readonly root: ScriptRootFrame;
  private readonly source;
  private readonly stack: ScriptNestedFrame[];
  private readonly start;
  private optional: boolean;
  private separated: boolean;
  private readonly syntax;
  private terminator: ScriptTerminator | null;
  // A template literal's `${…}` leaves a `this` outside any function to the value around it (R17).
  private readonly deferThis: boolean;
  private thisOutside: number | null;

  // The innermost open frame, or the root when nothing is open.
  private get frame(): ScriptFrame {
    return this.stack.at(-1) ?? this.root;
  }

  constructor(source: string, start: number, syntax: ScriptSyntax, deferThis = false) {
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
    this.deferThis = deferThis;
    this.thisOutside = null;
  }

  // An `if` whose consequent is finished waits for the next token: `else` continues it, and anything
  // else ends it before that token is handled (an `if` in a finished alternate ends with it). A `try`
  // (R16) waits the same way: after its block for `catch` or `finally`, one of which must come, and after
  // its catch for a `finally`, which may.
  anticipate(token: ScriptToken) {
    this.guard("add to");

    const word = token.type == "keyword" ? token.name : null;

    // `case` and `default` (R17) end the statements of the case before them, a `break` without its `;` too.
    if((word == "case" || word == "default") && this.stack.some(open => open.kind == "switch" && open.phase == "statements")) {
      this.settle();
      this.closeStatements(token.start);

      const frame = this.frame;

      if(frame.kind == "switch" && frame.phase == "statements")
        this.endStatement(frame, token.start);
    }

    for(let frame = this.frame; ; frame = this.frame) {
      if(frame.kind == "if" && frame.phase == "else") {
        if(word == "else")
          return;

        this.closeIf(frame, null, token.start);
      } else if(frame.kind == "try" && frame.phase == "caught") {
        if(word == "finally")
          return;

        this.closeTry(frame, null);
      } else if(frame.kind == "try" && frame.phase == "catch") {
        if(word == "catch" || word == "finally")
          return;

        throw new ParseError(`The "try" needs a "catch" or a "finally"`, frame.start);
      } else {
        return;
      }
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
      throw unexpectedToken(token);

    const arrow: ScriptFunctionFrame = {
      kind: "function",
      arrow: true,
      concise: false,
      mode: "arrow",
      value: null,
      pending: [],
      name: null,
      parameters: [frame.value],
      rest: null,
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

    if(frame.kind == "switch" && (frame.phase == "case" || frame.phase == "statements")) {
      if(frame.phase == "statements")
        this.endStatement(frame, token.start);

      const { cases, discriminant, start } = frame;

      if(!discriminant)
        throw unexpectedToken(token);

      this.stack.pop();

      this.placeStatement({
        type: "switch",
        discriminant,
        cases,
        source: this.source.slice(start, token.end),
        start,
        end: token.end,
      });

      return;
    }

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
      const { bodyStart, name, parameters, rest, start, statements } = frame;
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

      if(frame.arrow) {
        this.place({ type: "arrowFunction", parameters, rest, body, source, start, end: token.end });

        return;
      }

      const definition: ScriptFunction = { type: "function", name, parameters, rest, body, source, start, end: token.end };
      const owner = this.frame;

      // A named function where a statement starts is a declaration (R17): it ends at its `}`, as in
      // JavaScript, and is declared before its statements run (see Evaluator.run()).
      if(name && this.holdsStatements(owner) && this.idle(owner))
        this.placeStatement(definition);
      else
        this.place(definition);

      return;
    }

    if(frame.kind == "pattern" && frame.shape == "object") {
      this.patternItem(frame, token, true);
      this.stack.pop();

      this.placePattern({
        type: "objectPattern",
        properties: frame.properties,
        rest: frame.rest?.type == "identifier" ? frame.rest : null,
        source: this.source.slice(frame.start, token.end),
        start: frame.start,
        end: token.end,
      });

      return;
    }

    if(frame.kind != "object")
      throw unexpectedToken(token);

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
      if(frame.accessor)
        throw new ParseError(`A "${frame.accessor.kind}" accessor needs "(" after its name`, token.start);

      frame.mode = "operand";

      return;
    }

    // `{ key: target }` in a pattern (R16).
    if(frame.kind == "pattern" && frame.mode == "colon") {
      frame.mode = "parameter";

      return;
    }

    // The `:` after a case's test, or after `default` (R17): its statements follow.
    if(frame.kind == "switch" && frame.phase == "test") {
      const entry = frame.cases.at(-1);

      if(!entry || (frame.mode == "colon" ? false : frame.mode != "operator" || !frame.value))
        throw new ParseError("Expected an expression", token.start);

      if(frame.mode == "operator") {
        this.reduce(frame);
        entry.test = frame.value;
      }

      frame.value = null;
      frame.phase = "statements";
      frame.mode = "operand";

      return;
    }

    // `name:` where a statement starts (R17): a label, for the statement that follows.
    const pending = frame.pending.length;

    if(this.holdsStatements(frame) && frame.mode == "operator" && frame.value?.type == "identifier" && !pending) {
      const label = frame.value;

      for(const open of this.functionStack()) {
        if(open.kind == "label" && open.label.name == label.name)
          throw new ParseError(`The label "${label.name}" is already in use around here`, label.start);
      }

      frame.value = null;
      frame.mode = "operand";

      this.stack.push({
        kind: "label",
        mode: "operand",
        value: null,
        pending: [],
        label,
        start: label.start,
      });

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

    throw unexpectedToken(token);
  }

  // `,` separates a function's parameters, or finishes an object property and waits for the next key.
  comma(token: ScriptComma) {
    this.guard("add to");
    this.settle();

    const frame = this.frame;

    if(frame.kind == "pattern") {
      this.patternItem(frame, token, false);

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

    // Between two expressions, where JavaScript allows it: `a = 1, b = 2`, `(a, b)`, a `for`'s parts.
    if(this.takesSequence(frame)) {
      this.reduce(frame, SEQUENCE_PRECEDENCE);

      const left = frame.value;

      if(!left)
        throw unexpectedToken(token);

      frame.pending.push({
        kind: "sequence",
        precedence: SEQUENCE_PRECEDENCE,
        left,
      });

      frame.value = null;
      frame.mode = "operand";

      return;
    }

    if(frame.kind != "object")
      throw unexpectedToken(token);

    this.commit(frame, token);

    frame.mode = "key";
  }

  // `{` starts a function's body after its parameters, and a block where a statement starts (as in
  // JavaScript, so an object literal there needs brackets). Anywhere else, it starts an object literal,
  // which may only appear where a value is expected.
  open(token: ScriptOpenBrace) {
    this.guard("add to");

    const frame = this.frame;

    if(this.takesPattern(frame)) {
      this.pushPattern("object", token.start);

      return;
    }

    // A `try`'s blocks (R16): after `try`, after `catch` (with or without its name) and after `finally`.
    if(frame.kind == "try" && frame.mode == "brace") {
      if(frame.phase == "param")
        frame.phase = "handler";

      frame.mode = "keyword";
      this.pushBlock(token.start);

      return;
    }

    if(frame.kind == "function" && frame.mode == "brace") {
      frame.bodyStart = token.start;
      frame.mode = "operand";

      return;
    }

    // A switch's `{`: its cases follow (R17).
    if(frame.kind == "switch" && frame.phase == "brace") {
      frame.phase = "case";
      frame.mode = "keyword";

      return;
    }

    if(this.holdsStatements(frame) && this.idle(frame)) {
      this.pushBlock(token.start);

      return;
    }

    if(frame.mode != "operand")
      throw unexpectedToken(token);

    this.stack.push({
      kind: "object",
      mode: "key",
      key: null,
      accessor: null,
      method: false,
      value: null,
      pending: [],
      properties: [],
      spread: null,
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

    // `case test:` or `default:` (R17): a case of the switch starts.
    if(frame.kind == "switch" && (frame.phase == "case" || frame.phase == "statements") && (token.name == "case" || token.name == "default")) {
      if(token.name == "default" && frame.cases.some(entry => !entry.test))
        throw new ParseError(`A "switch" can only have one "default"`, token.start);

      const entry = {
        test: null,
        statements: [],
      };

      frame.cases.push(entry);
      frame.statements = entry.statements;
      frame.phase = "test";
      frame.mode = token.name == "case" ? "operand" : "colon";

      return;
    }

    if(token.name == "else") {
      if(frame.kind != "if" || frame.phase != "else")
        throw unexpectedToken(token);

      frame.phase = "alternate";
      frame.mode = "operand";

      return;
    }

    // A `do`'s `while`, and a `try`'s `catch` and `finally` (R16).
    if(frame.kind == "loop" && frame.phase == "while" && token.name == "while") {
      frame.phase = "test";
      frame.mode = "parenthesis";

      return;
    }

    if(frame.kind == "try" && frame.phase == "catch" && token.name == "catch") {
      frame.phase = "param";
      frame.mode = "brace";
      frame.catchStart = token.start;

      return;
    }

    if(frame.kind == "try" && (frame.phase == "catch" || frame.phase == "caught") && token.name == "finally") {
      frame.phase = "finalizer";
      frame.mode = "brace";

      return;
    }

    // `for (const key in …)`: what was declared is the loop's name.
    if(token.name == "in" && this.loopBinding(frame, "forIn"))
      return;

    if(token.name == "in" && frame.kind == "loop" && frame.phase == "init")
      throw new ParseError(`"for…in" declares its name with let or const`, token.start);

    // `for (let i = 0; …)`: a declaration may start a `for`'s parts.
    if(frame.kind == "loop" && frame.phase == "init" && frame.mode == "operand" && !frame.value && !frame.pending.length && (token.name == "let" || token.name == "const")) {
      this.pushDeclaration(token.name, token.start);

      return;
    }

    if(this.holdsStatements(frame) && this.idle(frame) && this.statement(frame, token))
      return;

    // `key in object` and `value instanceof Class` are binary operators after a value.
    if(mode == "operator" && isScriptOperator("binary", token.name)) {
      this.operator({
        type: "operator",
        symbol: token.name,
        source: token.source,
        start: token.start,
        end: token.end,
      });

      return;
    }

    if(mode == "key" || mode == "property" || (frame.kind == "object" && this.startAccessor(frame))) {
      this.operand({
        ...token,
        type: "identifier",
      });

      return;
    }

    // `this` (R17), inside a function the template writes: arrow functions take it from around them.
    if(mode == "operand" && token.name == "this") {
      this.checkThis(token.start);
      this.place({
        type: "this",
        source: token.source,
        start: token.start,
        end: token.end,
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
        rest: null,
        statements: [],
        bodyStart: null,
        start: token.start,
      });

      return;
    }

    // `new` (R16) reads its callee in a frame of its own, until its arguments or whatever ends it.
    if(mode == "operand" && token.name == "new") {
      this.stack.push({
        kind: "new",
        mode: "operand",
        value: null,
        pending: [],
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

    throw new ParseError(`"${token.name}" is a reserved word and can't be used here`, token.start);
  }

  // A number is a value wherever a value can start.
  // A number is a value wherever a value can start, and an object literal's key where a key can (R17).
  number(token: ScriptNumber) {
    this.guard("add to");

    const frame = this.frame;
    const literal: ScriptLiteral = {
      type: "literal",
      value: token.value,
      source: token.source,
      start: token.start,
      end: token.end,
    };

    if(frame.kind == "object" && (frame.mode == "key" || this.startAccessor(frame))) {
      frame.key = literal;
      frame.mode = "colon";

      return;
    }

    if(frame.mode != "operand")
      throw unexpectedToken(token);

    this.place(literal);
  }

  // `?.` after a finished value: what follows (a name, a call's `(` or a `[`) is skipped, along with the
  // rest of the chain, when the value is null or undefined.
  optionalChain(token: ScriptOptionalChain) {
    this.guard("add to");

    const frame = this.frame;

    // As in JavaScript, `new a?.b()` isn't allowed: what would it construct?
    if(frame.kind == "new")
      throw new ParseError(`An optional chain can't be part of what "new" constructs`, token.start);

    if(frame.mode != "operator" || !frame.value)
      throw unexpectedToken(token);

    frame.mode = "property";
    this.optional = true;
  }

  // `[` starts an array literal where a value starts, and a computed member after a finished value
  // (`a[b]`, or `a?.[b]` after `?.`). Like `.` and calls, a member takes the bare value before it, and
  // the frame waits for the finished member as its value.
  openBracket(token: ScriptOpenBracket) {
    this.guard("add to");

    const frame = this.frame;

    if(this.takesPattern(frame)) {
      this.pushPattern("array", token.start);

      return;
    }

    // `{ [name]: value }` (R17): a computed key, read in a frame of its own up to its `]`.
    if(frame.kind == "object" && (frame.mode == "key" || this.startAccessor(frame))) {
      this.stack.push({
        kind: "computedKey",
        mode: "operand",
        value: null,
        pending: [],
        start: token.start,
      });

      return;
    }

    if(frame.mode == "operand") {
      this.stack.push({
        kind: "array",
        mode: "operand",
        value: null,
        pending: [],
        elements: [],
        spread: null,
        start: token.start,
      });

      return;
    }

    const optional = frame.mode == "property" && this.optional;

    if((frame.mode != "operator" && !optional) || !frame.value)
      throw unexpectedToken(token);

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

    if(frame.kind == "pattern" && frame.shape == "array") {
      this.patternItem(frame, token, true);
      this.stack.pop();

      this.placePattern({
        type: "arrayPattern",
        elements: frame.items,
        rest: frame.rest,
        source: this.source.slice(frame.start, token.end),
        start: frame.start,
        end: token.end,
      });

      return;
    }

    if(frame.kind == "array") {
      // Nothing after `[` or after a trailing comma means there's no element to add.
      if(frame.mode != "operand" || frame.pending.length || frame.spread != null)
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

    if(frame.kind == "computedKey") {
      if(frame.mode != "operator" || !frame.value)
        throw new ParseError("Expected an expression", token.start);

      this.reduce(frame);
      this.stack.pop();

      const owner = this.frame;

      if(owner.kind != "object")
        throw unexpectedToken(token);

      owner.key = {
        type: "computedKey",
        expression: frame.value,
        source: this.source.slice(frame.start, token.end),
        start: frame.start,
        end: token.end,
      };
      owner.mode = "colon";

      return;
    }

    if(frame.kind != "index")
      throw unexpectedToken(token);

    if(frame.mode != "operator" || !frame.value)
      throw new ParseError("Expected an expression", token.start);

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
      throw unexpectedToken(token);

    frame.mode = "property";
  }

  // An operator's kind depends on where it appears. Where a value should start, only a prefix
  // operator fits. After a finished value, it's binary or an assignment: pending operations that bind
  // at least as tightly are folded first, then the value waits as the left operand (or target).
  operator(token: ScriptOperator) {
    this.guard("add to");
    this.closeNew();

    const frame = this.frame;
    const { symbol } = token;

    if(isScriptOperator("update", symbol)) {
      this.update(frame, symbol, token);

      return;
    }

    // `let a = …`: the `=` after a declared name starts its value.
    if(frame.kind == "declaration" && frame.mode == "separator" && symbol == "=") {
      frame.mode = "operand";

      return;
    }

    // `= default` after an item of a pattern or a parameter list (R16); `{ a = 1 }` is a shorthand's.
    if(frame.kind == "pattern" && symbol == "=" && (frame.mode == "separator" || frame.mode == "colon")) {
      if(frame.mode == "colon")
        frame.target = this.shorthandTarget(frame, token);

      if(frame.restStart != null)
        throw new ParseError("A rest element can't have a default", token.start);

      frame.mode = "operand";

      return;
    }

    if(frame.mode == "operand") {
      if(!isScriptOperator("prefix", symbol))
        throw unexpectedToken(token);

      this.prefix(symbol, token.start);

      return;
    }

    if(frame.mode != "operator" || !frame.value)
      throw unexpectedToken(token);

    if(isScriptOperator("assignment", symbol)) {
      const precedence = scriptOperatorPrecedence("assignment", symbol);

      // Right to left: an earlier assignment at the same level keeps waiting, so `a = b = c` is `a = (b = c)`.
      this.reduce(frame, precedence + 1);

      const target = frame.value;

      if(target.type != "identifier" && target.type != "member")
        throw new ParseError(`Can't assign to "${target.source}"`, target.start);

      if(isOptionalChain(target))
        throw new ParseError(`Can't assign to an optional chain, "${target.source}"`, target.start);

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
        throw new ParseError(`The operand before "**" needs brackets when it starts with a prefix operator`, token.start);

      // Left to right: an earlier operator at the same level is folded first, so `a === b === c` is
      // `(a === b) === c`. Right to left (`**`): it keeps waiting, so `a ** b ** c` is `a ** (b ** c)`.
      this.reduce(frame, isMember(RIGHT_TO_LEFT, symbol) ? precedence + 1 : precedence);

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
      throw unexpectedToken(token);

    frame.value = null;
    frame.mode = "operand";
  }

  // `(` means one of four things, by position: a function's parameter list (in its header), a call (after
  // a finished value), and where a value starts, an arrow function's parameters or a group. Those last
  // two read the same until after the `)`, so the lexer has looked ahead and says which (`token.arrow`).
  openParenthesis(token: ScriptOpenParenthesis) {
    this.guard("add to");

    const frame = this.frame;

    // A function's parameters, and m-for's `(item, index) in …`, are read as a list of patterns (R16).
    if(frame.kind == "function" && (frame.mode == "name" || frame.mode == "parenthesis")) {
      frame.mode = "parameter";
      this.pushPattern("parameters", token.start);

      return;
    }

    if(frame.kind == "root" && frame.mode == "alias") {
      this.pushPattern("aliases", token.start);

      return;
    }

    // `key(` in an object literal starts a method, or an accessor's function (R17): the property's value.
    if(frame.kind == "object" && frame.mode == "colon" && frame.key) {
      frame.method = true;
      frame.mode = "operand";

      this.stack.push({
        kind: "function",
        arrow: false,
        concise: false,
        mode: "parameter",
        value: null,
        pending: [],
        name: null,
        parameters: [],
        rest: null,
        statements: [],
        bodyStart: null,
        start: token.start,
      });

      this.pushPattern("parameters", token.start);

      return;
    }

    // `if (`: the test follows.
    if(frame.kind == "if" && frame.mode == "parenthesis") {
      frame.mode = "operand";

      return;
    }

    // A loop's `(` (R16): a `for`'s parts, or a `while`'s or `do`'s condition, follow.
    if(frame.kind == "loop" && frame.mode == "parenthesis") {
      if(frame.phase == "head")
        frame.phase = "init";

      frame.mode = "operand";

      return;
    }

    // `switch (`: the discriminant follows (R17).
    if(frame.kind == "switch" && frame.phase == "head") {
      frame.phase = "discriminant";
      frame.mode = "operand";

      return;
    }

    // A catch's `(name)`, read as a list of one pattern.
    if(frame.kind == "try" && frame.phase == "param" && frame.mode == "brace") {
      this.pushPattern("parameters", token.start);

      return;
    }

    if(frame.mode == "operand" && token.arrow) {
      this.stack.push({
        kind: "function",
        arrow: true,
        concise: false,
        mode: "parameter",
        value: null,
        pending: [],
        name: null,
        parameters: [],
        rest: null,
        statements: [],
        bodyStart: null,
        start: token.start,
      });

      this.pushPattern("parameters", token.start);

      return;
    }

    if(frame.mode == "operand") {
      this.stack.push({
        kind: "group",
        mode: "operand",
        value: null,
        pending: [],
        start: token.start,
      });

      return;
    }

    // `new Callee(`: the arguments follow, in a call frame that builds the `new` (R16).
    if(frame.kind == "new" && frame.mode == "operator" && frame.value) {
      this.stack.pop();

      this.stack.push({
        kind: "call",
        mode: "operand",
        value: null,
        pending: [],
        callee: frame.value,
        arguments: [],
        construct: true,
        optional: false,
        spread: null,
        start: frame.start,
      });

      return;
    }

    const optional = frame.mode == "property" && this.optional;

    if((frame.mode != "operator" && !optional) || !frame.value)
      throw unexpectedToken(token);

    // Like `.`, a call takes the bare value before it, without folding anything pending: so `!f()`
    // is `!(f())` and `a + f()` is `a + (f())`. The frame waits for the finished call as its value.
    this.stack.push({
      kind: "call",
      mode: "operand",
      value: null,
      pending: [],
      callee: frame.value,
      arguments: [],
      construct: false,
      optional,
      spread: null,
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
    this.settle();

    const frame = this.frame;

    // The end of a function's parameters, or of m-for's aliases (both read as lists of patterns, R16).
    if(frame.kind == "pattern" && (frame.shape == "parameters" || frame.shape == "aliases")) {
      this.patternItem(frame, token, true);
      this.stack.pop();
      this.closeList(frame, token);

      return;
    }

    // `for (let i = 0)`: a `for`'s declaration ends at its `;`.
    if(frame.kind == "declaration" && this.stack.at(-2)?.kind == "loop")
      throw new ParseError(`Expected ";"`, token.start);

    if(frame.kind == "loop" && frame.mode != "parenthesis" && (frame.phase == "init" || frame.phase == "test" || frame.phase == "update" || frame.phase == "right")) {
      this.loopHead(frame, token);

      return;
    }

    // `switch (discriminant)`: its `{` follows (R17).
    if(frame.kind == "switch" && frame.phase == "discriminant") {
      if(frame.mode != "operator" || !frame.value)
        throw new ParseError("Expected an expression", token.start);

      this.reduce(frame);

      frame.discriminant = frame.value;
      frame.value = null;
      frame.phase = "brace";
      frame.mode = "brace";

      return;
    }

    // `if (test)`: the consequent follows.
    if(frame.kind == "if" && frame.phase == "test") {
      if(frame.mode != "operator" || !frame.value)
        throw new ParseError("Expected an expression", token.start);

      this.reduce(frame);

      frame.test = frame.value;
      frame.value = null;
      frame.phase = "consequent";
      frame.mode = "operand";

      return;
    }

    if(frame.kind == "group") {
      if(frame.mode != "operator" || !frame.value)
        throw new ParseError("Expected an expression", token.start);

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
      throw unexpectedToken(token);

    // Nothing after `(` or after a trailing comma means there's no argument to add.
    if(frame.mode != "operand" || frame.pending.length || frame.spread != null)
      this.argument(frame, token);

    this.stack.pop();

    this.place(frame.construct
      ? {
        type: "new",
        callee: frame.callee,
        arguments: frame.arguments,
        source: this.source.slice(frame.start, token.end),
        start: frame.start,
        end: token.end,
      }
      : {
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
    this.closeNew();

    const frame = this.frame;

    if(frame.mode != "operator" || !frame.value)
      throw unexpectedToken(token);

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

    // `break name` or `continue name` (R17): the label of a statement around it.
    if(frame.kind == "return" && (frame.keyword == "break" || frame.keyword == "continue") && frame.mode == "keyword" && !frame.label && node.type == "identifier") {
      this.checkLabel(frame.keyword, node);
      frame.label = node;

      return;
    }

    // `for (const item of …)` (R16): what was declared is the loop's name.
    if(node.type == "identifier" && node.name == "of") {
      if(this.loopBinding(frame, "forOf"))
        return;

      if(frame.kind == "loop" && frame.phase == "init")
        throw new ParseError(`"for…of" declares its name with let or const`, node.start);
    }

    // m-for's alias: one name (a pattern, or a list in brackets, is read by a pattern frame); then `of` (a
    // name, not a keyword) works like `in`.
    if(frame.kind == "root" && frame.mode == "alias") {
      if(node.type != "identifier")
        throw unexpectedToken(node);

      frame.aliases.push(node);
      frame.mode = "in";

      return;
    }

    if(frame.kind == "root" && frame.mode == "in") {
      if(node.type != "identifier" || node.name != "of")
        throw new ParseError(`Expected "in" or "of"`, node.start);

      frame.mode = "operand";

      return;
    }

    // In a pattern (R16): a name it binds, or an object pattern's key.
    if(frame.kind == "pattern" && frame.mode == "parameter") {
      if(node.type != "identifier")
        throw unexpectedToken(node);

      frame.target = node;
      frame.mode = "separator";

      return;
    }

    if(frame.kind == "pattern" && frame.mode == "key") {
      frame.key = node;
      frame.mode = "colon";

      return;
    }

    // In a declaration, a name is what's declared.
    if(frame.kind == "declaration" && frame.mode == "name") {
      if(node.type != "identifier")
        throw unexpectedToken(node);

      frame.target = node;
      frame.mode = "separator";

      return;
    }

    // In a function's header, a name before its `(` is the function's own.
    if(frame.kind == "function" && frame.mode == "name") {
      if(node.type != "identifier")
        throw unexpectedToken(node);

      frame.name = node;
      frame.mode = "parenthesis";

      return;
    }

    if(frame.mode == "property") {
      if(node.type != "identifier" || !frame.value)
        throw unexpectedToken(node);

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

    if(frame.kind == "object" && (frame.mode == "key" || this.startAccessor(frame))) {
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
        ? new ParseError("Expected an expression", token.start)
        : new ParseError(`The "?" is missing its ":"`, frame.start);

    if(frame.kind == "root" && this.syntax == "body")
      this.separated = true;

    // A `return` (or `throw`, `break`, `continue`) or a declaration in progress ends here.
    if(this.closeStatement(token.start))
      return;

    // A `for`'s first two parts end at their `;` (R16).
    if(frame.kind == "loop" && frame.loop == "for" && (frame.phase == "init" || frame.phase == "test")) {
      this.loopPart(frame, token);

      return;
    }

    // Statements live in body code's root, function bodies, blocks, an `if`'s branches and a loop's body;
    // anywhere else `;` doesn't belong. `if (a);` has an empty consequent, and `while (a);` an empty body.
    const branch = (frame.kind == "if" && (frame.phase == "consequent" || frame.phase == "alternate")) || (frame.kind == "loop" && frame.phase == "body");

    if(branch && !frame.value && !frame.pending.length) {
      this.placeStatement({ type: "block", statements: [], source: ";", start: token.start, end: token.end });

      return;
    }

    if(!this.holdsStatements(frame))
      throw unexpectedToken(token);

    this.endStatement(frame, token.start);
  }

  // `...` (R16) where an array's element, a call's argument or an object's property starts: what follows is
  // spread into it. The frame keeps where it started until that item is added.
  spread(token: ScriptEllipsis) {
    this.guard("add to");

    const frame = this.frame;

    if((frame.kind == "array" || frame.kind == "call") && frame.mode == "operand" && !frame.pending.length && frame.spread == null) {
      frame.spread = token.start;

      return;
    }

    if(frame.kind == "object" && frame.mode == "key") {
      frame.spread = token.start;
      frame.mode = "operand";

      return;
    }

    // A rest item in a pattern or a parameter list.
    if(frame.kind == "pattern" && (frame.mode == "parameter" || frame.mode == "key") && frame.restStart == null) {
      frame.restStart = token.start;
      frame.mode = "parameter";

      return;
    }

    throw unexpectedToken(token);
  }

  // A regular expression (R17) is a value wherever a value can start; the lexer has checked it.
  regex(node: ScriptRegex) {
    this.guard("add to");
    this.place(node);
  }

  // A template literal (R16) is a value wherever a value can start; the lexer has parsed its expressions,
  // and any `this` in them is checked here, where it's known whether a function is around it (R17).
  template(node: ScriptTemplate) {
    this.guard("add to");

    if(node.thisOutside != null)
      this.checkThis(node.thisOutside);

    this.place(node);
  }

  terminate(token: ScriptTerminator) {
    this.guard("add to");

    if(this.terminator)
      throw unexpectedToken(token);

    this.finish(token.start);

    this.terminator = token;
  }

  protected conclude() {
    const position = this.terminator?.start ?? this.source.length;

    if(this.syntax == "iteration" && this.root.mode != "operand" && this.root.mode != "operator")
      throw new ParseError(`m-for needs "item in list"`, position);

    this.finish(position);

    const node = this.syntax == "body"
      ? this.expressionOrBody(position)
      : this.syntax == "iteration"
        ? this.iteration()
        : this.root.value;

    if(!node)
      throw new ParseError("Expected an expression", position);

    const end = this.terminator?.end ?? node.end;

    return {
      node,
      terminator: this.terminator,
      thisOutside: this.thisOutside,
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
      throw new ParseError("Expected an expression", position);

    if(frame.mode == "property")
      throw new ParseError("Expected a property name", position);

    this.reduce(frame);

    const { value } = frame;

    frame.value = null;
    frame.mode = "operand";

    if(!value)
      return;

    if(frame.kind == "if" || frame.kind == "loop" || frame.kind == "label")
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
      throw new ParseError(`The "{" is never closed`, frame.start);

    if(frame.kind == "switch")
      throw new ParseError(`The "switch" is never closed`, frame.start);

    if(frame.kind == "function" && !frame.concise)
      throw new ParseError("The function is never closed", frame.start);

    if(frame.kind == "call" || frame.kind == "group")
      throw new ParseError(`The "(" is never closed`, frame.start);

    if(frame.kind == "array" || frame.kind == "index" || frame.kind == "computedKey")
      throw new ParseError(`The "[" is never closed`, frame.start);

    if(frame.kind == "pattern")
      throw new ParseError(`The "${frame.shape == "object" ? "{" : frame.shape == "array" ? "[" : "("}" is never closed`, frame.start);

    // In body code, a root with nothing in it is just an empty statement.
    const empty = this.syntax == "body" && frame.kind == "root" && !frame.pending.length;

    if(frame.mode == "operand" && !empty)
      throw new ParseError("Expected an expression", position);

    if(frame.mode == "property")
      throw new ParseError("Expected a property name", position);

    if(frame.kind == "conditional")
      throw new ParseError(`The "?" is missing its ":"`, frame.start);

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

        const { parameters, rest, start, value: body } = frame;

        this.stack.pop();

        this.place({
          type: "arrowFunction",
          parameters,
          rest,
          body,
          source: this.source.slice(start, body.end),
          start,
          end: body.end,
        });
      } else if(frame.kind == "new" && frame.mode == "operator" && frame.value) {
        this.endNew(frame, frame.value);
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
      case "loop":
        return frame.phase == "body";
      case "label":
        return true;
      case "switch":
        return frame.phase == "statements";
      default:
        return false;
    }
  }

  // Whether a frame that holds statements is between them, with nothing in progress: a statement can start.
  private idle(frame: ScriptStatementFrame) {
    return frame.mode == "operand" && !frame.value && !frame.pending.length;
  }

  // Starts the statement a keyword begins, if it begins one: `if`, `return`, `let` or `const`, and since R16
  // the loops, `try`, `throw`, `break` and `continue`.
  private statement(frame: ScriptStatementFrame, token: ScriptKeyword) {
    switch(token.name) {
      case "while":
      case "do":
      case "for":
        this.pushLoop(token.name, token.start);

        return true;
      case "try":
        this.stack.push({
          kind: "try",
          phase: "block",
          mode: "brace",
          value: null,
          pending: [],
          block: null,
          param: null,
          handler: null,
          catchStart: token.start,
          start: token.start,
        });

        return true;
      case "throw":
      case "break":
      case "continue":
        this.pushJump(token.name, token.start);

        return true;
      case "switch":
        this.stack.push({
          kind: "switch",
          phase: "head",
          mode: "parenthesis",
          value: null,
          pending: [],
          discriminant: null,
          cases: [],
          statements: [],
          start: token.start,
        });

        return true;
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
        this.pushJump("return", token.start);

        return true;
      case "let":
      case "const":
        // As in JavaScript: a declaration as an `if`'s whole branch, or a loop's whole body, would have
        // nothing to belong to.
        if(frame.kind == "if" || frame.kind == "loop" || frame.kind == "label")
          throw new ParseError(`A declaration can't be an "if" branch, a loop's body or a label's statement on its own; put it in a block`, token.start);

        this.pushDeclaration(token.name, token.start);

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

    // A `for`'s declaration, a loop's body (which ends it, or leads to a `do`'s `while`), and a `try`'s
    // blocks (R16).
    if(frame.kind == "loop" && frame.phase == "init" && statement.type == "declaration") {
      frame.init = statement;
      frame.phase = "test";
      frame.mode = "operand";

      return;
    }

    if(frame.kind == "loop" && frame.phase == "body") {
      frame.body = statement;

      if(frame.loop == "do") {
        frame.phase = "while";
        frame.mode = "keyword";
      } else {
        this.closeLoop(frame, statement.end);
      }

      return;
    }

    if(frame.kind == "try") {
      this.tryPart(frame, statement);

      return;
    }

    // A label's statement finishes it (R17).
    if(frame.kind == "label") {
      this.stack.pop();

      this.placeStatement({
        type: "labeled",
        label: frame.label,
        body: statement,
        source: this.source.slice(frame.start, statement.end),
        start: frame.start,
        end: statement.end,
      });

      return;
    }

    if(!this.holdsStatements(frame) || frame.kind == "if" || frame.kind == "loop")
      throw unexpectedToken(statement);

    frame.statements.push(statement);
  }

  // Finishes an `if` (with its alternate, if any) and places it as a statement.
  private closeIf(frame: ScriptIfFrame, alternate: ScriptStatement | null, position: number) {
    const { consequent, start, test } = frame;

    if(!test || !consequent)
      throw new ParseError("Expected a statement", position);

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
        throw new ParseError("Expected an expression", position);

      if(frame.mode == "property")
        throw new ParseError("Expected a property name", position);

      this.reduce(frame);
      this.stack.pop();

      const { keyword, label, start, value } = frame;
      const end = value?.end ?? label?.end ?? start + keyword.length;
      const span = { source: this.source.slice(start, end), start, end };

      if(keyword == "return") {
        this.placeStatement({ type: "return", argument: value, ...span });
      } else if(keyword == "throw") {
        if(!value)
          throw new ParseError(`"throw" needs a value`, start);

        this.placeStatement({ type: "throw", argument: value, ...span });
      } else {
        // A `break` without a label needs a loop or a `switch` around it (R17); with one, its label will do.
        if(keyword == "break" && !label && !this.inside("break"))
          throw new ParseError(`"break" only works inside a loop or a "switch"`, start);

        this.placeStatement({ type: keyword, label, ...span });
      }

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

      // A loop's body that's an expression without its `;` ends it; a `try` whose catch is done ends too
      // (R16). Anything else unfinished is an error.
      if(frame.kind == "loop") {
        if(frame.phase != "body")
          throw new ParseError(`The "${frame.loop == "do" ? "do" : frame.loop == "while" ? "while" : "for"}" isn't finished`, frame.start);

        if(!frame.value && !frame.pending.length)
          throw new ParseError("Expected a statement", position);

        this.endStatement(frame, position);
        continue;
      }

      if(frame.kind == "try") {
        if(frame.phase != "caught")
          throw new ParseError(`The "try" needs a "catch" or a "finally"`, frame.start);

        this.closeTry(frame, null);
        continue;
      }

      // A label's statement that's an expression without its `;` ends it (R17).
      if(frame.kind == "label") {
        if(!frame.value && !frame.pending.length)
          throw new ParseError("Expected a statement", position);

        this.endStatement(frame, position);
        continue;
      }

      if(frame.kind != "if")
        return;

      if(frame.phase == "else")
        this.closeIf(frame, null, position);
      else if(frame.phase == "test")
        throw new ParseError(`The "if" is missing its ${frame.mode == "parenthesis" ? "condition" : '")"'}`, frame.start);
      else if(!frame.value && !frame.pending.length)
        throw new ParseError("Expected a statement", position);
      else
        this.endStatement(frame, position);
    }
  }

  // Adds the declarator in progress (`name`, `name = value` or `pattern = value`) to its declaration.
  private declarator(frame: ScriptDeclarationFrame, position: number) {
    const { target } = frame;

    if(!target || frame.mode == "name")
      throw new ParseError("Expected a name", position);

    if(frame.mode == "operand" || frame.mode == "property")
      throw new ParseError("Expected an expression", position);

    this.reduce(frame);

    const init = frame.mode == "operator" ? frame.value : null;

    if(!init && (frame.declaration == "const" || target.type != "identifier"))
      throw new ParseError(`"${frame.declaration} ${target.source}" needs a value`, target.start);

    const end = init?.end ?? target.end;

    frame.declarators.push({
      type: "declarator",
      target,
      init,
      source: this.source.slice(target.start, end),
      start: target.start,
      end,
    });

    frame.target = null;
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
      throw frame.mode == "operand" && (frame.pending.length || frame.spread != null)
        ? new ParseError("Expected an expression", token.start)
        : unexpectedToken(token);

    this.reduce(frame);

    if(frame.value)
      frame.arguments.push(this.spreading(frame, frame.value));

    frame.value = null;
    frame.mode = "operand";
  }

  // Adds the element in progress to its array. It must be a finished expression: `[a, , b]` leaves a hole,
  // which isn't supported.
  private element(frame: ScriptArrayFrame, token: SourceSpan) {
    if(frame.mode != "operator" || !frame.value) {
      if(frame.spread != null)
        throw new ParseError("Expected an expression", token.start);

      throw frame.mode == "operand" && !frame.pending.length
        ? new ParseError("Empty array slots aren't supported", token.start)
        : unexpectedToken(token);
    }

    this.reduce(frame);

    if(frame.value)
      frame.elements.push(this.spreading(frame, frame.value));

    frame.value = null;
    frame.mode = "operand";
  }

  // Adds the property in progress to its object: `key: value`, a shorthand `key` on its own, `...value`, or
  // a method or accessor, whose value is its function (R17).
  private commit(frame: ScriptObjectFrame, token: SourceSpan) {
    if(frame.mode == "operator")
      this.reduce(frame);

    const { accessor, key, method, value } = frame;

    if(frame.spread != null) {
      if(frame.mode != "operator" || !value)
        throw new ParseError("Expected an expression", token.start);

      frame.properties.push(this.spreadOf(frame.spread, value));
      frame.spread = null;
    } else if(key && frame.mode == "colon" && key.type == "identifier" && !accessor) {
      frame.properties.push({
        type: "property",
        kind: "value",
        key,
        value: key,
        shorthand: true,
        source: key.source,
        start: key.start,
        end: key.end,
      });
    } else if(key && frame.mode == "operator" && value && (method || !accessor)) {
      if(accessor && value.type == "function")
        this.checkAccessor(accessor.kind, value, key);

      // An accessor's source starts at its `get` or `set`.
      const start = accessor?.start ?? key.start;

      frame.properties.push({
        type: "property",
        kind: accessor?.kind ?? "value",
        key,
        value,
        shorthand: false,
        source: this.source.slice(start, value.end),
        start,
        end: value.end,
      });
    } else if(accessor) {
      throw new ParseError(`A "${accessor.kind}" accessor needs "(" after its name`, token.start);
    } else {
      throw unexpectedToken(token);
    }

    frame.key = null;
    frame.value = null;
    frame.accessor = null;
    frame.method = false;
  }

  // `this` only means something inside a function the template writes (not an arrow, which takes it from
  // around it); a template literal's expression leaves the question to the value around it (R17).
  private checkThis(position: number) {
    if(this.stack.some(open => open.kind == "function" && !open.arrow))
      return;

    if(!this.deferThis)
      throw new ParseError(`"this" only works inside a function written here, such as an object's method`, position);

    this.thisOutside ??= position;
  }

  // As in JavaScript: a getter takes no parameters, a setter exactly one (R17).
  private checkAccessor(accessor: "get" | "set", definition: ScriptFunction, key: ScriptObjectKey) {
    const count = definition.parameters.length + (definition.rest ? 1 : 0);

    if(accessor == "get" && count != 0)
      throw new ParseError(`The getter "${key.source}" can't take parameters`, definition.start);

    if(accessor == "set" && (count != 1 || definition.rest))
      throw new ParseError(`The setter "${key.source}" takes exactly one parameter`, definition.start);
  }

  // `get` or `set` read as a key, with another key arriving after it (R17): the word starts an accessor,
  // and the frame reads that key. `{ get: 1 }`, `{ get }` and `{ get() {} }` are a key named get, as before.
  private startAccessor(frame: ScriptObjectFrame) {
    const { key } = frame;

    if(frame.mode != "colon" || frame.accessor || key?.type != "identifier")
      return false;

    if(key.name != "get" && key.name != "set")
      return false;

    frame.accessor = {
      kind: key.name,
      start: key.start,
    };
    frame.key = null;
    frame.mode = "key";

    return true;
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
          throw new ParseError(`"??" can't be mixed with "&&" or "||" without brackets`, pending.left.start);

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
      case "update":
        return this.updated(pending.operator, true, operand, pending.start, operand.end);
      // A comma after a sequence continues it, so `a, b, c` is one sequence of three.
      case "sequence": {
        const { left } = pending;

        return {
          type: "sequence",
          expressions: [...(left.type == "sequence" ? left.expressions : [left]), operand],
          source: this.source.slice(left.start, operand.end),
          start: left.start,
          end: operand.end,
        };
      }
      case "prefix":
        // `delete` removes a property, so it needs a member (in brackets or not): JavaScript refuses a name
        // in strict mode, and anything else would delete nothing.
        if(pending.operator == "delete" && unwrapGroups(operand).type != "member")
          throw new ParseError(`"delete" needs a property, like "object.key", but got "${operand.source}"`, operand.start);

        return {
          type: "unary",
          operator: pending.operator,
          argument: pending.operator == "delete" ? unwrapGroups(operand) : operand,
          source: this.source.slice(pending.start, operand.end),
          start: pending.start,
          end: operand.end,
        };
    }
  }

  // A prefix operator where a value should start: the frame keeps expecting an operand, and the prefix is
  // applied once that operand is finished.
  private prefix(symbol: ScriptPrefixOperator, start: number) {
    // `new -A` isn't JavaScript: `new` takes a name or member chain (R16).
    if(this.frame.kind == "new")
      throw new ParseError(`Unexpected "${symbol}"`, start);

    this.frame.pending.push({
      kind: "prefix",
      operator: symbol,
      precedence: scriptOperatorPrecedence("prefix", symbol),
      start,
    });
  }

  private pushBlock(start: number) {
    this.stack.push({
      kind: "block",
      mode: "operand",
      value: null,
      pending: [],
      statements: [],
      start,
    });
  }

  private pushDeclaration(declaration: "const" | "let", start: number) {
    this.stack.push({
      kind: "declaration",
      declaration,
      mode: "name",
      value: null,
      pending: [],
      target: null,
      declarators: [],
      start,
    });
  }

  // `return`, `throw`, `break` or `continue`. `continue` only makes sense inside a loop (of this function),
  // and `break` inside a loop or a `switch`, unless it names a label (R17), which is checked once it's read
  // (closeStatement()). Neither reads a value: they wait for their statement's end, and a label.
  private pushJump(keyword: ScriptReturnFrame["keyword"], start: number) {
    const jump = keyword == "break" || keyword == "continue";

    if(keyword == "continue" && !this.inside("continue"))
      throw new ParseError(`"continue" only works inside a loop`, start);

    this.stack.push({
      kind: "return",
      keyword,
      mode: jump ? "keyword" : "operand",
      value: null,
      pending: [],
      label: null,
      start,
    });
  }

  // Whether what `break` or `continue` (without a label) ends is open, inside the innermost function (or
  // the value itself): a loop's body for either, and a `switch`'s statements for `break` (R17).
  private inside(keyword: "break" | "continue") {
    for(const frame of this.functionStack()) {
      if(frame.kind == "loop" && frame.phase == "body")
        return true;

      if(frame.kind == "switch" && frame.phase == "statements" && keyword == "break")
        return true;
    }

    return false;
  }

  // The frames open inside the innermost function (or the value itself), innermost first.
  private functionStack() {
    const frames: ScriptFrame[] = [];

    for(let index = this.stack.length - 1; index >= 0; index--) {
      const frame = this.stack[index];

      if(!frame || frame.kind == "function")
        break;

      frames.push(frame);
    }

    return frames;
  }

  // `break name` needs a label `name` around it, inside this function; `continue name` needs that label
  // to be a loop's, perhaps with other labels between (`a: b: for (…)`) (R17).
  private checkLabel(keyword: "break" | "continue", label: ScriptIdentifier) {
    const frames = this.functionStack();
    const index = frames.findIndex(frame => frame.kind == "label" && frame.label.name == label.name);

    if(index < 0)
      throw new ParseError(`There's no label "${label.name}" around this "${keyword}"`, label.start);

    if(keyword == "break")
      return;

    // The frames are innermost first, so what the label holds is just before it.
    let held = index - 1;

    while(frames[held]?.kind == "label")
      held--;

    if(frames[held]?.kind != "loop")
      throw new ParseError(`"continue ${label.name}" needs "${label.name}" to be a loop's label`, label.start);
  }

  // A loop (R16): a `do` starts with its body, a `for` with its `(`, a `while` with its condition's `(`.
  private pushLoop(loop: "do" | "for" | "while", start: number) {
    this.stack.push({
      kind: "loop",
      loop,
      phase: loop == "do" ? "body" : loop == "for" ? "head" : "test",
      mode: loop == "do" ? "operand" : "parenthesis",
      value: null,
      pending: [],
      init: null,
      binding: null,
      test: null,
      update: null,
      right: null,
      body: null,
      start,
    });
  }

  // `of` or `in` right after the name declared at the start of a `for` (R16): the loop is a `for…of` or
  // `for…in`, the declaration is its binding, and what it loops over follows.
  private loopBinding(frame: ScriptFrame, loop: "forIn" | "forOf") {
    const owner = this.stack.at(-2);

    if(frame.kind != "declaration" || frame.mode != "separator" || frame.declarators.length || !frame.target || owner?.kind != "loop" || owner.phase != "init")
      return false;

    this.stack.pop();

    owner.loop = loop;
    owner.binding = { kind: frame.declaration, target: frame.target };
    owner.phase = "right";
    owner.mode = "operand";

    return true;
  }

  // The `;` after a `for`'s first or second part, each of which may be empty (R16).
  private loopPart(frame: ScriptLoopFrame, token: SourceSpan) {
    if(frame.mode == "operand" && frame.pending.length)
      throw new ParseError("Expected an expression", token.start);

    if(frame.mode == "property")
      throw new ParseError("Expected a property name", token.start);

    this.reduce(frame);

    if(frame.phase == "init") {
      frame.init = frame.value;
      frame.phase = "test";
    } else {
      frame.test = frame.value;
      frame.phase = "update";
    }

    frame.value = null;
    frame.mode = "operand";
  }

  // The `)` that ends a loop's head (R16): a `while`'s condition (its body follows), a `do`'s (which ends
  // the loop), a `for`'s update (which may be empty), or what `for…in` or `for…of` loops over.
  private loopHead(frame: ScriptLoopFrame, token: SourceSpan) {
    if(frame.mode == "operand" && frame.pending.length)
      throw new ParseError("Expected an expression", token.start);

    if(frame.mode == "property")
      throw new ParseError("Expected a property name", token.start);

    if(frame.loop == "for" && frame.phase != "update")
      throw new ParseError(`Expected ";"`, token.start);

    this.reduce(frame);

    const { value } = frame;

    if(!value && frame.loop != "for")
      throw new ParseError("Expected an expression", token.start);

    if(frame.loop == "for")
      frame.update = value;
    else if(frame.phase == "right")
      frame.right = value;
    else
      frame.test = value;

    frame.value = null;
    frame.mode = "operand";

    if(frame.loop == "do")
      this.closeLoop(frame, token.end);
    else
      frame.phase = "body";
  }

  // Finishes a loop and places it as a statement (R16).
  private closeLoop(frame: ScriptLoopFrame, end: number) {
    const { binding, body, init, right, start, test, update } = frame;
    const span = { source: this.source.slice(start, end), start, end };

    if(!body)
      throw new ParseError("Expected a statement", end);

    this.stack.pop();

    switch(frame.loop) {
      case "for":
        this.placeStatement({ type: "for", init, test, update, body, ...span });

        return;
      case "forIn":
      case "forOf":
        if(!binding || !right)
          throw new ParseError("Expected an expression", end);

        this.placeStatement({ type: frame.loop, kind: binding.kind, target: binding.target, right, body, ...span });

        return;
      case "do":
      case "while":
        if(!test)
          throw new ParseError("Expected an expression", end);

        this.placeStatement(frame.loop == "do" ? { type: "doWhile", body, test, ...span } : { type: "while", test, body, ...span });

        return;
    }
  }

  // One of a `try`'s blocks arrives (R16): its own, its catch's or its finally's.
  private tryPart(frame: ScriptTryFrame, statement: ScriptStatement) {
    if(statement.type != "block")
      throw unexpectedToken(statement);

    if(frame.phase == "block") {
      frame.block = statement;
      frame.phase = "catch";
    } else if(frame.phase == "handler") {
      frame.handler = {
        type: "catch",
        param: frame.param,
        body: statement,
        source: this.source.slice(frame.catchStart, statement.end),
        start: frame.catchStart,
        end: statement.end,
      };
      frame.phase = "caught";
    } else if(frame.phase == "finalizer") {
      this.closeTry(frame, statement);
    } else {
      throw unexpectedToken(statement);
    }
  }

  // Finishes a `try`, which needs a catch, a finally or both, and places it as a statement.
  private closeTry(frame: ScriptTryFrame, finalizer: ScriptBlock | null) {
    const { block, handler, start } = frame;

    if(!block || (!handler && !finalizer))
      throw new ParseError(`The "try" needs a "catch" or a "finally"`, start);

    const end = (finalizer ?? handler ?? block).end;

    this.stack.pop();

    this.placeStatement({
      type: "try",
      block,
      handler,
      finalizer,
      source: this.source.slice(start, end),
      start,
      end,
    });
  }

  // Whether a pattern can start here (R16): a declaration's name, an item of a pattern or a parameter list,
  // or m-for's alias.
  // Whether a comma here joins two expressions into a sequence: after a finished value, in a frame that
  // reads an expression on its own (a statement, brackets, a `for`'s parts, an `if`'s test, a computed key).
  // Lists — calls, arrays, objects, patterns, declarations — take their commas first.
  private takesSequence(frame: ScriptFrame) {
    if(frame.mode != "operator" || !frame.value)
      return false;

    switch(frame.kind) {
      case "block":
      case "computedKey":
      case "group":
      case "if":
      case "index":
      case "loop":
      case "return":
      case "root":
        return true;
      case "function":
        return frame.bodyStart != null;
      default:
        return false;
    }
  }

  private takesPattern(frame: ScriptFrame) {
    return (frame.kind == "pattern" && frame.mode == "parameter")
      || (frame.kind == "declaration" && frame.mode == "name")
      || (frame.kind == "root" && frame.mode == "alias");
  }

  private pushPattern(shape: ScriptPatternFrame["shape"], start: number) {
    this.stack.push({
      kind: "pattern",
      shape,
      mode: shape == "object" ? "key" : "parameter",
      value: null,
      pending: [],
      key: null,
      target: null,
      items: [],
      properties: [],
      rest: null,
      restStart: null,
      start,
    });
  }

  // Ends the item in progress in a pattern or a list of them (R16), at a `,` or at the closing bracket
  // (`closing`), where an empty item is a trailing comma or an empty list. Only an array pattern has holes;
  // a `...` item must be the last, and in an object pattern it's a name.
  private patternItem(frame: ScriptPatternFrame, token: SourceSpan, closing: boolean) {
    if(frame.mode == "colon") {
      frame.target = this.shorthandTarget(frame, token);
      frame.mode = "separator";
    }

    let item: ScriptPatternTarget | null = null;

    if(frame.mode == "operand" || frame.mode == "operator") {
      if(frame.mode == "operand" || !frame.value || !frame.target)
        throw new ParseError("Expected an expression", token.start);

      this.reduce(frame);

      const { target, value } = frame;

      item = {
        type: "patternDefault",
        target,
        value,
        source: this.source.slice(target.start, value.end),
        start: target.start,
        end: value.end,
      };
    } else if(frame.mode == "separator" && frame.target) {
      item = frame.target;
    }

    if(!item) {
      if(frame.restStart != null || frame.key)
        throw new ParseError("Expected a name", token.start);

      if(!closing) {
        if(frame.shape != "array")
          throw unexpectedToken(token);

        frame.items.push(null);
      }

      return;
    }

    if(frame.restStart != null) {
      if(item.type == "patternDefault")
        throw new ParseError("A rest element can't have a default", item.start);

      if(frame.shape == "object" && item.type != "identifier")
        throw new ParseError("The rest of an object pattern must be a name", item.start);

      if(!closing)
        throw new ParseError("A rest element must be the last", frame.restStart);

      frame.rest = item;
    } else if(frame.shape == "object") {
      const { key } = frame;

      if(!key)
        throw unexpectedToken(token);

      frame.properties.push({
        type: "patternProperty",
        key,
        value: item,
        shorthand: (item.type == "patternDefault" ? item.target : item) === key,
        source: this.source.slice(key.start, item.end),
        start: key.start,
        end: item.end,
      });
    } else {
      frame.items.push(item);
    }

    frame.key = null;
    frame.target = null;
    frame.value = null;
    frame.restStart = null;
    frame.mode = frame.shape == "object" ? "key" : "parameter";
  }

  // `{ a }` or `{ a = 1 }` in a pattern: the key is the name it binds, so it must be a name.
  private shorthandTarget(frame: ScriptPatternFrame, token: SourceSpan): ScriptIdentifier {
    if(frame.key?.type != "identifier")
      throw unexpectedToken(token);

    return frame.key;
  }

  // A finished array or object pattern goes where it was started: an item of the pattern or list below,
  // a declaration's target, or m-for's alias.
  private placePattern(pattern: ScriptArrayPattern | ScriptObjectPattern) {
    const frame = this.frame;

    if((frame.kind == "pattern" && frame.mode == "parameter") || (frame.kind == "declaration" && frame.mode == "name")) {
      frame.target = pattern;
      frame.mode = "separator";

      return;
    }

    if(frame.kind == "root" && frame.mode == "alias") {
      frame.aliases.push(pattern);
      frame.mode = "in";

      return;
    }

    throw unexpectedToken(pattern);
  }

  // A finished list in brackets: a function's parameters (its `=>` or `{` comes next), or m-for's aliases
  // (`in` or `of` comes next) — one to three patterns, without defaults or a rest, binding different names.
  private closeList(list: ScriptPatternFrame, token: SourceSpan) {
    const owner = this.frame;
    const items = list.items.flatMap(item => item ? [item] : []);

    if(owner.kind == "function") {
      owner.parameters = items;
      owner.rest = list.rest;
      owner.mode = owner.arrow ? "arrow" : "brace";

      return;
    }

    // A catch's name: one name or pattern, without a default or a rest (R16).
    if(owner.kind == "try") {
      const [param] = items;

      if(items.length != 1 || list.rest || !param || param.type == "patternDefault")
        throw new ParseError("A catch takes one name or pattern", list.start);

      owner.param = param;
      owner.phase = "handler";

      return;
    }

    if(owner.kind != "root")
      throw unexpectedToken(token);

    if(list.rest)
      throw new ParseError("m-for's names can't have a rest", list.rest.start);

    const aliases: ScriptPattern[] = [];

    for(const item of items) {
      if(item.type == "patternDefault")
        throw new ParseError("m-for's names can't have defaults", item.start);

      aliases.push(item);
    }

    if(!aliases.length)
      throw new ParseError("Expected a name", token.start);

    if(aliases.length > 3)
      throw new ParseError("m-for takes at most three names: value, key and index", aliases[3]?.start ?? token.start);

    const names = new Set<string>();

    for(const name of aliases.flatMap(patternNames)) {
      if(names.has(name.name))
        throw new ParseError(`"${name.name}" is already a name in this m-for`, name.start);

      names.add(name.name);
    }

    owner.aliases = aliases;
    owner.mode = "in";
  }

  // `++` or `--` (R16): before a value, it waits like a prefix; after a finished value, it applies to it at
  // once, since only members and calls bind tighter, and those are already part of the value.
  private update(frame: ScriptFrame, symbol: ScriptUpdateOperator, token: ScriptOperator) {
    if(frame.mode == "operand" && frame.kind != "new") {
      frame.pending.push({
        kind: "update",
        operator: symbol,
        precedence: scriptOperatorPrecedence("update", symbol),
        start: token.start,
      });

      return;
    }

    if(frame.mode != "operator" || !frame.value)
      throw unexpectedToken(token);

    frame.value = this.updated(symbol, false, frame.value, frame.value.start, token.end);
  }

  // The `++` or `--` node, once its target is known: something that can be assigned to, as for `=`.
  private updated(operator: ScriptUpdateOperator, prefix: boolean, target: ScriptNode, start: number, end: number): ScriptUpdate {
    const verb = operator == "++" ? "increment" : "decrement";

    if(target.type != "identifier" && target.type != "member")
      throw new ParseError(`Can't ${verb} "${target.source}"`, target.start);

    if(isOptionalChain(target))
      throw new ParseError(`Can't ${verb} an optional chain, "${target.source}"`, target.start);

    return {
      type: "update",
      operator,
      prefix,
      argument: target,
      source: this.source.slice(start, end),
      start,
      end,
    };
  }

  // The item just finished, as a spread if a `...` came before it (R16); the frame is ready for the next.
  private spreading(frame: ScriptArrayFrame | ScriptCallFrame, value: ScriptNode): ScriptNode | ScriptSpread {
    const start = frame.spread;

    frame.spread = null;

    return start == null ? value : this.spreadOf(start, value);
  }

  // `...value`, from the `...` at `start`.
  private spreadOf(start: number, value: ScriptNode): ScriptSpread {
    return {
      type: "spread",
      argument: value,
      source: this.source.slice(start, value.end),
      start,
      end: value.end,
    };
  }

  // Ends each finished `new` on top that has no arguments, before an operator or `?` that follows it:
  // `new Date + 1` is `(new Date) + 1` (R16).
  private closeNew() {
    for(let frame = this.frame; frame.kind == "new" && frame.mode == "operator" && frame.value; frame = this.frame)
      this.endNew(frame, frame.value);
  }

  // A `new` that ends without arguments (`new Date`): what it read is its callee.
  private endNew(frame: ScriptNewFrame, callee: ScriptNode) {
    this.stack.pop();

    this.place({
      type: "new",
      callee,
      arguments: [],
      source: this.source.slice(frame.start, callee.end),
      start: frame.start,
      end: callee.end,
    });
  }

  // Puts a finished value into the innermost frame.
  private place(node: ScriptNode) {
    const frame = this.frame;

    if(frame.mode != "operand")
      throw unexpectedToken(node);

    frame.value = node;
    frame.mode = "operator";
  }
}
