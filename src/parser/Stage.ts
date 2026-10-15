import { ElementNode, EndTagToken, Node, Parameter, StartTagToken, TagCapToken, Token } from "#parser";

export default class Stage {
  readonly roots: Node[];

  private done;
  private pending: ElementNode | null;
  private readonly stack: ElementNode[];

  private get children() {
    return this.stack.at(-1)?.children ?? this.roots;
  }

  constructor() {
    this.roots = [];
    this.done = false;
    this.pending = null;
    this.stack = [];
  }

  append(node: Node) {
    if(this.done)
      throw new Error("Cannot append to an ended stage.");

    if (this.pending)
      throw new Error(`Unexpected content inside the <${this.pending.tag}> tag.`);

    this.track(node.source);

    this.children.push(node);
  }

  cap(token: TagCapToken) {
    if(this.done)
      throw new Error("Cannot cap an ended stage.");

    if (!this.pending)
      throw new Error(`Stray ">" at ${token.start}.`);

    this.track([token]);

    this.children.push(this.pending);

    if (!token.sealed && !this.pending.void)
      this.stack.push(this.pending)

    this.pending = null;
  }

  close(token: EndTagToken) {
    if(this.done)
      throw new Error("Cannot close an ended stage.");

    const element = this.stack.at(-1);

    if (!element)
      throw new Error(`Unexpected </${token.tag}> at ${token.start}.`);

    if (element.tag != token.tag)
      throw new Error(`Expected </${element.tag}> but found </${token.tag}> at ${token.start}.`);

    this.track([token]);
    
    this.stack.pop();
  }

  end() {
    if (this.pending)
      throw new Error(`<${this.pending.tag}> at ${this.pending.source[0].start} is missing its ">".`);

    const element = this.stack.at(-1);
    
    if (element)
      throw new Error(`<${element.tag}> at ${element.source[0].start} is never closed.`);

    this.done = true;

    return this.roots;
  }

  open(token: StartTagToken, index: number) {
    if(this.done)
      throw new Error("Cannot open an ended stage.");

    if (this.pending)
      throw new Error(`<${token.tag}> at ${token.start} starts inside another tag.`);

    this.track([token]);

    this.pending = {
      type: "element",
      tag: token.tag,
      name: token.name,
      parameters: [],
      children: [],
      void: token.kind == "void-element",
      source: [token],
      start: index,
      end: index + 1,
    };
  }

  parameter(parameter: Parameter) {
    if(this.done)
      throw new Error("Cannot add parameter to an ended stage.");

    if (!this.pending)
      throw new Error(`Parameter "${parameter.key}" at ${parameter.start} is outside a tag.`);

    this.track(parameter.source);

    this.pending.parameters.push(parameter);
  }

  private track(tokens: Token[]) {
    for(const element of this.stack) {
      element.end += tokens.length;

      element.source.push(...tokens);
    }

    if(this.pending) {
      this.pending.end += tokens.length;

      this.pending.source.push(...tokens);
    }
  }
}
