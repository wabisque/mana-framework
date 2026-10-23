import type {
  TemplateDocumentHead,
  TemplateElement,
  TemplateEndTag,
  TemplateExtract,
  TemplateNode,
  TemplateParameter,
  TemplateStartTag,
  TemplateTagCap,
} from "#parser";
import Stage from "#parser/Stage";
import { assertDirectiveHost } from "#utilities/directive";

export default class TemplateStage extends Stage<TemplateExtract> {
  private buffer: TemplateDocumentHead | null;
  private readonly roots: TemplateNode[];
  private readonly source;
  private readonly stack: TemplateElement[];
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
      throw new Error(`Unexpected content inside the <${this.buffer.startTag.tag}> tag.`);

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
    
    const element: TemplateElement = {
      type: "element",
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

    this.children.push(element);

    if(!tagCap.sealed && !startTag.isVoid)
      this.stack.push(element);

    this.buffer = null;
  }

  close(endTag: TemplateEndTag) {
    this.guard("close");

    const element = this.stack.at(-1);

    if(!element)
      throw new Error(`Unexpected </${endTag.tag}> at ${endTag.start}.`);

    if(element.startTag.tag != endTag.tag)
      throw new Error(`Expected </${element.startTag.tag}> but found </${endTag.tag}> at ${endTag.start}.`);

    this.track(endTag.source);

    element.endTag = endTag;

    this.stack.pop();
  }

  open(startTag: TemplateStartTag) {
    this.guard("open");

    if(this.buffer)
      throw new Error(`<${startTag.tag}> at ${startTag.start} starts inside another tag.`);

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
      throw new Error(`<${this.buffer.startTag.tag}> at ${this.buffer.startTag.start} is missing its ">".`);

    const element = this.stack.at(-1);

    if(element)
      throw new Error(`<${element.startTag.tag}> at ${element.startTag.start} is never closed.`);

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
    for(const element of this.stack) {
      element.source += source;
      element.end += source.length;
    }
  }
}
