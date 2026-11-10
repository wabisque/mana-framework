import type {
  FileExtract,
  FileScript,
  FileStyle,
  FileTemplateBlock,
  FileTextBlock,
  TemplateExtract,
} from "#parser";
import ParseError from "#parser/ParseError";
import Stage from "#parser/Stage";

// Where a `.mana` file's blocks are checked and gathered (F1): one `<template>`, which takes no
// attributes; at most one `<script>`, TypeScript with `lang="ts"` or JavaScript without; any number of
// `<style>`s, global, or `scoped` (F3). `<script setup>` waits for stage 3.
export default class FileStage extends Stage<FileExtract> {
  private script: FileScript | null;
  private readonly source;
  private readonly styles: FileStyle[];
  private template: TemplateExtract | null;

  constructor(source: string) {
    super();

    this.script = null;
    this.source = source;
    this.styles = [];
    this.template = null;
  }

  addTemplate(block: FileTemplateBlock) {
    this.guard("add a template to");

    if(this.template)
      throw new ParseError("A .mana file has one <template>", block.start);

    const [attribute] = block.attributes;

    if(attribute)
      throw new ParseError("<template> takes no attributes", attribute.start);

    this.template = block.content;
  }

  addScript(block: FileTextBlock<"script">) {
    this.guard("add a script to");

    if(this.script)
      throw new ParseError("A .mana file has at most one <script>", block.start);

    let lang: FileScript["lang"] = "js";

    for(const attribute of block.attributes) {
      if(attribute.name == "lang" && attribute.value == "ts")
        lang = "ts";
      else if(attribute.name == "lang")
        throw new ParseError(`<script lang="${attribute.value ?? ""}"> isn't supported: use lang="ts", or leave lang out for JavaScript`, attribute.start);
      else if(attribute.name == "setup")
        throw new ParseError("<script setup> isn't supported yet: export the definition with defineComponent()", attribute.start);
      else
        throw new ParseError(`<script> takes only lang="ts", not "${attribute.name}"`, attribute.start);
    }

    this.script = {
      lang,
      source: block.content.source,
      start: block.content.start,
      end: block.content.end,
    };
  }

  addStyle(block: FileTextBlock<"style">) {
    this.guard("add a style to");

    let scoped = false;

    for(const attribute of block.attributes) {
      if(attribute.name == "scoped" && attribute.value == null)
        scoped = true;
      else if(attribute.name == "scoped")
        throw new ParseError("scoped takes no value", attribute.start);
      else
        throw new ParseError(`<style> takes only scoped, not "${attribute.name}"`, attribute.start);
    }

    this.styles.push({
      scoped,
      source: block.content.source,
      start: block.content.start,
      end: block.content.end,
    });
  }

  // A file needs its template; the script and styles are up to it.
  protected conclude() {
    if(!this.template)
      throw new ParseError("A .mana file needs a <template>", 0);

    return {
      template: this.template,
      script: this.script,
      styles: this.styles,
      source: this.source,
      start: 0,
      end: this.source.length,
    };
  }
}
