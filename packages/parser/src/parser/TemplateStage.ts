import {
  assertDirectiveHost,
  assertTagParameters,
  branchDirective,
  directiveLabel,
  parameterStart,
} from "#internal/directive";
import { isHTMLWhitespace } from "#internal/html";
import type {
  SourceSpan,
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
import ParseError from "#parser/ParseError";
import Stage from "#parser/Stage";

export default class TemplateStage extends Stage<TemplateExtract> {

  private buffer: TemplateTagHead | null;
  // Where the last token ended: the end of the template, once they're all in.
  private reach;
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
    this.reach = start;
    this.stack = [];
  }

  append(node: TemplateNode) {
    this.guard("append to");

    if(this.buffer)
      throw new ParseError(`Unexpected content inside the <${this.buffer.startTag.tagName}> tag`, node.start);

    this.track(node);

    this.children.push(node);
  }

  cap(tagCap: TemplateTagCap) {
    this.guard("cap");

    if(!this.buffer)
      throw new ParseError(`Stray ">"`, tagCap.start);

    this.track(tagCap);

    const { startTag, parameters } = this.buffer;

    // Element-level rules: now that the whole tag is known, each built-in directive can check its host.
    for(const parameter of parameters) {
      if(parameter.type == "directive" && !parameter.isCustom)
        assertDirectiveHost(parameter, startTag);
    }

    // Then the rules across parameters: one directive per group, and no repeats.
    assertTagParameters(parameters);

    // `<Template m-slot>` gives content to the component whose tag it's directly inside (C9), which may
    // be `<Component :is>`.
    const slot = parameters.find(parameter => parameter.type == "directive" && !parameter.isCustom && parameter.name == "slot");
    const owner = this.stack.at(-1);

    if(slot && startTag.kind == "artefact" && owner?.type != "component" && !(owner?.type == "artefact" && owner.startTag.name == "component"))
      throw new ParseError(`<template ${slot.source.trim()}> must be directly inside a component's tag`, startTag.start);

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
      throw new ParseError(`Unexpected </${endTag.tagName}>`, endTag.start);

    if(tag.startTag.tagName != endTag.tagName)
      throw new ParseError(`Expected </${tag.startTag.tagName}> but found </${endTag.tagName}>`, endTag.start);

    this.track(endTag);

    tag.endTag = endTag;

    this.stack.pop();
  }

  open(startTag: TemplateStartTag) {
    this.guard("open");

    if(this.buffer)
      throw new ParseError(`<${startTag.tagName}> starts inside another tag`, startTag.start);

    this.track(startTag);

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

      throw new ParseError(`${label} is outside a tag`, parameterStart(parameter));
    }

    this.track(parameter);

    this.buffer.parameters.push(parameter);
  }

  protected conclude() {
    if(this.buffer)
      throw new ParseError(`<${this.buffer.startTag.tagName}> is missing its ">"`, this.buffer.startTag.start);

    const open = this.stack.at(-1);

    if(open)
      throw new ParseError(`<${open.startTag.tagName}> is never closed`, open.startTag.start);

    // A template runs to the end of its last token: the end of its source, or, when a terminator ends
    // it, just before its end tag (TemplateLexer).
    const end = this.reach;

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
      if(chain && (node.type == "comment" || (node.type == "text" && isHTMLWhitespace(node.content)))) {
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

      const directive = branchDirective(node);

      if(directive?.name == "elseIf" || directive?.name == "else") {
        if(!chain)
          throw new ParseError(`${directiveLabel(directive.name)} doesn't follow an m-if or m-else-if`, parameterStart(directive));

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

  private track(span: SourceSpan) {
    for(const tag of this.stack) {
      tag.source += span.source;
      tag.end += span.source.length;
    }

    this.reach = span.end;
  }
}
