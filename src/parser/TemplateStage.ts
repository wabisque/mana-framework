import type {
  TemplateDocumentBuffer,
  TemplateElement,
  TemplateEndTag,
  TemplateNode,
  TemplateParameter,
  TemplateStartTag,
  TemplateTagCap,
} from "#parser";

export default class TemplateStage {
  private buffer: TemplateDocumentBuffer | null;
  private done;
  private readonly roots: TemplateNode[];
  private readonly stack: TemplateElement[];

  private get children() {
    return this.stack.at(-1)?.children ?? this.roots;
  }

  constructor() {
    this.roots = [];
    this.done = false;
    this.buffer = null;
    this.stack = [];
  }

  append(node: TemplateNode) {
    if(this.done)
      throw new Error("Cannot append to an ended stage.");

    if (this.buffer)
      throw new Error(`Unexpected content inside the <${this.buffer.startTag.tag}> tag.`);

    this.track(node.source);

    this.children.push(node);
  }

  cap(tagCap: TemplateTagCap) {
    if(this.done)
      throw new Error("Cannot cap an ended stage.");

    if (!this.buffer)
      throw new Error(`Stray ">" at ${tagCap.start}.`);

    this.track(tagCap.source);

    const { startTag, parameters } = this.buffer;
    const element: TemplateElement = {
      type: "element",
      startTag: startTag,
      tagCap,
      endTag: null,
      parameters,
      children: [],
      source: startTag.source
        + parameters
          .map(parameter => parameter.source)
          .join("")
        +tagCap.source,
      start: startTag.start,
      end: tagCap.end,
    };

    this.children.push(element);

    if (!tagCap.sealed && !startTag.isVoid)
      this.stack.push(element)

    this.buffer = null;
  }

  close(endTag: TemplateEndTag) {
    if(this.done)
      throw new Error("Cannot close an ended stage.");

    const element = this.stack.at(-1);

    if (!element)
      throw new Error(`Unexpected </${endTag.tag}> at ${endTag.start}.`);

    if (element.startTag.tag != endTag.tag)
      throw new Error(`Expected </${element.startTag.tag}> but found </${endTag.tag}> at ${endTag.start}.`);

    this.track(endTag.source);
    
    element.endTag = endTag;
    
    this.stack.pop();
  }

  end() {
    if(!this.done) {
      if (this.buffer)
        throw new Error(`<${this.buffer.startTag.tag}> at ${this.buffer.startTag.start} is missing its ">".`);

      const element = this.stack.at(-1);
      
      if (element)
        throw new Error(`<${element.startTag.tag}> at ${element.startTag.start} is never closed.`);

      this.done = true;
    }

    return this.roots;
  }

  open(startTag: TemplateStartTag) {
    if(this.done)
      throw new Error("Cannot open an ended stage.");

    if (this.buffer)
      throw new Error(`<${startTag.tag}> at ${startTag.start} starts inside another tag.`);

    this.track(startTag.source);

    this.buffer = {
      startTag: startTag,
      parameters: [],
    };
  }

  parameter(parameter: TemplateParameter) {
    if(this.done)
      throw new Error("Cannot add parameter to an ended stage.");

    switch(parameter.type) {
      case "attribute":
        if(!this.buffer)
          throw new Error(`Attribute "${parameter.key}" at ${parameter.start} is outside a tag.`);

        break;
      case "directive":
        if(!this.buffer)
          throw new Error(`Directive "m-${parameter.name}" at ${parameter.start} is outside a tag.`);

        break;
    }

    this.track(parameter.source);

    this.buffer.parameters.push(parameter);
  }

  private track(source: string) {
    for(const element of this.stack) {
      element.source += source;
      element.end += source.length;
    }
  }
}
