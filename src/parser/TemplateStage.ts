import type {
  TemplateEndTag,
  TemplateExtract,
  TemplateNode,
  TemplateParameter,
  TemplateStartTag,
  TemplateTag,
  TemplateTagCap,
  TemplateTagHead,
} from "#parser";
import Stage from "#parser/Stage";
import { assertDirectiveHost } from "#utilities/directive";

export default class TemplateStage extends Stage<TemplateExtract> {
  private buffer: TemplateTagHead | null;
  private readonly roots: TemplateNode[];
  private readonly source;
  private readonly stack: TemplateTag[];
  private readonly start;

  private get children() {
    return this.stack.at(-1)?.children ?? this.roots;
  }

  constructor(source: string, start: number) {
    super();

    this.roots = [];
    this.source = source;
    this.start = start;
    this.buffer = null;
    this.stack = [];
  }

  append(node: TemplateNode) {
    this.guard("append to");

    if(this.buffer)
      throw new Error(`Unexpected content inside the <${this.buffer.startTag.tagName}> tag.`);

    this.track(node.source);

    this.children.push(node);
  }

  cap(tagCap: TemplateTagCap) {
    this.guard("cap");

    if(!this.buffer)
      throw new Error(`Stray ">" at ${tagCap.start}.`);

    this.track(tagCap.source);

    const { startTag, parameters } = this.buffer;

    // Element-level rules: now that the whole tag is known, each built-in directive can check its host.
    for(const parameter of parameters) {
      if(parameter.type == "directive" && !parameter.isCustom)
        assertDirectiveHost(parameter, startTag);
    }
    
    // The lexer's kind decides which node this becomes.
    const tag: TemplateTag = {
      type: startTag.kind,
      startTag,
      tagCap,
      endTag: null,
      parameters,
      children: [],
      source: startTag.source
        + parameters
          .map(parameter => parameter.source)
          .join("")
        + tagCap.source,
      start: startTag.start,
      end: tagCap.end,
    };

    this.children.push(tag);

    if(!tagCap.sealed && !startTag.isVoid)
      this.stack.push(tag);

    this.buffer = null;
  }

  close(endTag: TemplateEndTag) {
    this.guard("close");

    const tag = this.stack.at(-1);

    if(!tag)
      throw new Error(`Unexpected </${endTag.tagName}> at ${endTag.start}.`);

    if(tag.startTag.tagName != endTag.tagName)
      throw new Error(`Expected </${tag.startTag.tagName}> but found </${endTag.tagName}> at ${endTag.start}.`);

    this.track(endTag.source);

    tag.endTag = endTag;

    this.stack.pop();
  }

  open(startTag: TemplateStartTag) {
    this.guard("open");

    if(this.buffer)
      throw new Error(`<${startTag.tagName}> at ${startTag.start} starts inside another tag.`);

    this.track(startTag.source);

    this.buffer = {
      startTag,
      parameters: [],
    };
  }

  parameter(parameter: TemplateParameter) {
    this.guard("add a parameter to");

    if(!this.buffer) {
      const label = parameter.type == "attribute"
        ? `Attribute "${parameter.key}"`
        : `Directive "m-${parameter.name}"`;

      throw new Error(`${label} at ${parameter.start} is outside a tag.`);
    }

    this.track(parameter.source);

    this.buffer.parameters.push(parameter);
  }

  protected conclude() {
    if(this.buffer)
      throw new Error(`<${this.buffer.startTag.tagName}> at ${this.buffer.startTag.start} is missing its ">".`);

    const open = this.stack.at(-1);

    if(open)
      throw new Error(`<${open.startTag.tagName}> at ${open.startTag.start} is never closed.`);

    // A template runs to the end of its source.
    const end = this.source.length;

    return {
      nodes: this.roots,
      source: this.source.slice(this.start, end),
      start: this.start,
      end,
    };
  }

  private track(source: string) {
    for(const tag of this.stack) {
      tag.source += source;
      tag.end += source.length;
    }
  }
}
