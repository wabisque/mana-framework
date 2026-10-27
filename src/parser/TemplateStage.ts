import { assertDirectiveHost, assertTagParameters, directiveLabel, isGroupedDirective } from "#internal/directive";
import type {
  TemplateConditional,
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

export default class TemplateStage extends Stage<TemplateExtract> {
  // The m-if, m-else-if or m-else on a tag, if any. cap() already made sure there's at most one.
  private static branch(tag: TemplateTag) {
    return tag.parameters.find(parameter => isGroupedDirective(parameter, "selection")) ?? null;
  }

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

    // Then the rules across parameters: one directive per group, and no repeats.
    assertTagParameters(parameters);

    // `<template m-slot>` gives content to the component whose tag it's directly inside (C9), which may
    // be `<component :is>`.
    const slot = parameters.find(parameter => parameter.type == "directive" && !parameter.isCustom && parameter.name == "slot");
    const owner = this.stack.at(-1);

    if(slot && startTag.kind == "artefact" && owner?.type != "component" && !(owner?.type == "artefact" && owner.startTag.tagName == "component"))
      throw new Error(`<template ${slot.source.trim()}> at ${startTag.start} must be directly inside a component's tag.`);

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
        : `Directive "${directiveLabel(parameter.name)}"`;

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
      nodes: this.group(this.roots),
      source: this.source.slice(this.start, end),
      start: this.start,
      end,
    };
  }

  // m-if chains, grouped once every tag is complete: an m-if tag starts a conditional, and the m-else-if
  // and m-else tags right after it join it. Only whitespace and comments may sit between branches; they
  // belong to no branch, so they're dropped.
  private group(nodes: readonly TemplateNode[]) {
    const grouped: TemplateNode[] = [];
    let chain: TemplateConditional | null = null;
    let gap: TemplateNode[] = [];

    for(const node of nodes) {
      // After a branch, whitespace and comments wait: the next tag may continue the chain.
      if(chain && (node.type == "comment" || (node.type == "text" && !node.content.trim()))) {
        gap.push(node);
        continue;
      }

      // Anything else that isn't a tag ends the chain.
      if(!("parameters" in node)) {
        grouped.push(...gap, node);
        gap = [];
        chain = null;
        continue;
      }

      node.children = this.group(node.children);

      const directive = TemplateStage.branch(node);

      if(directive?.name == "elseIf" || directive?.name == "else") {
        if(!chain)
          throw new Error(`${directiveLabel(directive.name)} at ${directive.start} doesn't follow an m-if or m-else-if.`);

        gap = [];

        chain.branches.push({ directive, tag: node });
        chain.end = node.end;
        chain.source = this.source.slice(chain.start, chain.end);

        // Nothing can follow an m-else.
        if(directive.name == "else")
          chain = null;

        continue;
      }

      // An m-if starts a new chain; any other tag ends the current one.
      chain = directive
        ? {
          type: "conditional",
          branches: [{ directive, tag: node }],
          source: node.source,
          start: node.start,
          end: node.end,
        }
        : null;

      grouped.push(...gap, chain ?? node);
      gap = [];
    }

    grouped.push(...gap);

    return grouped;
  }

  private track(source: string) {
    for(const tag of this.stack) {
      tag.source += source;
      tag.end += source.length;
    }
  }
}
