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
  ScriptQuestion,
  ScriptRootFrame,
  ScriptString,
  ScriptTerminator,
  SourceSpan,
} from "#parser";
import Stage from "#parser/Stage";

export default class ScriptStage extends Stage<ScriptExtract> {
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
      throw unexpected(token);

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

    if(frame.kind == "conditional" && !frame.consequent && frame.mode == "operator" && frame.value) {
      frame.consequent = frame.value;
      frame.value = null;
      frame.mode = "operand";

      return;
    }

    throw unexpected(token);
  }

  // `,` finishes the property in progress and waits for the next key.
  comma(token: ScriptComma) {
    this.guard("add to");
    this.settle();

    const frame = this.frame;

    if(frame.kind != "object")
      throw unexpected(token);

    this.commit(frame, token);

    frame.mode = "key";
  }

  // `{` starts an object literal, which may only appear where a value is expected.
  open(token: ScriptOpenBrace) {
    this.guard("add to");

    if(this.frame.mode != "operand")
      throw unexpected(token);

    this.stack.push({
      kind: "object",
      mode: "key",
      key: null,
      value: null,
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
      throw unexpected(token);

    frame.mode = "property";
  }

  // `?` turns the finished value before it into a conditional's test. The conditional gets its own
  // frame for the branches, and the frame below waits for the finished conditional as its value.
  question(token: ScriptQuestion) {
    this.guard("add to");

    const frame = this.frame;

    if(frame.mode != "operator" || !frame.value)
      throw unexpected(token);

    this.stack.push({
      kind: "conditional",
      mode: "operand",
      value: null,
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
        throw unexpected(node);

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
      throw unexpected(token);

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
  }

  // A conditional's alternate has no closing token: it ends when something arrives that it can't
  // take (`,`, `}`, another `:`, the end of the value). Each finished conditional on top of the
  // stack is closed and placed in the frame below; that frame may itself be a finished conditional.
  private settle() {
    let frame = this.frame;

    while(frame.kind == "conditional" && frame.consequent && frame.mode == "operator" && frame.value) {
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
      throw unexpected(token);
    }

    frame.key = null;
    frame.value = null;
  }

  // Puts a finished value into the innermost frame.
  private place(node: ScriptNode) {
    const frame = this.frame;

    if(frame.mode != "operand")
      throw unexpected(node);

    frame.value = node;
    frame.mode = "operator";
  }
}

function unexpected(span: SourceSpan) {
  return new Error(`Unexpected "${span.source}" at ${span.start}.`);
}
