import { check } from "@mana-js/testing/check";
import { useDom } from "@mana-js/testing/dom";

useDom('<main id="app"></main>');

const warnings = [], errors = []; console.warn = m => warnings.push(m); console.error = (m, e) => errors.push(`${m} ${e?.message ?? ""}`);
const { ParseError, TemplateLexer, TemplateParser } = await import("@mana-js/parser");
const caught = work => { try { work(); return null; } catch(error) { return error; } };
// A template parsed in place in a file: from just after its <template>, up to its own </template> (F1, F2).
const inFile = source => TemplateParser.exec(source, { start: source.indexOf(">") + 1, terminator: "template" });
const names = nodes => nodes.flatMap(node => node.type == "text" ? [] : [node.startTag?.tagName ?? node.type]);

// ---------- Where it ends ----------
let file = "<template>\n  <p>{{ total }}</p>\n</template>\n\n<script lang=\"ts\">\nconst a = 1 < 2 && Array<string>;\n</script>\n";
let extract = inFile(file);
check("a file's template: parsed from its start, ending just before its </template>", names(extract.nodes).join() == "p" && extract.start == 10 && extract.end == file.indexOf("</template>") && file.slice(extract.end).startsWith("</template>"), `${extract.start} ${extract.end}`);
check("…its offsets are the file's own", extract.nodes.find(node => node.type == "element").startTag.start == file.indexOf("<p>"));
check("…and nothing after it is read: the script's < and Array<string> don't count", extract.nodes.length == 3);
file = `<template>
  <Card>
    <template #header><b>Title</b></template>
    <template #footer>
      <template m-if="more">More</template>
    </template>
  </Card>
</template>
<style scoped>p { color: red }</style>`;
extract = inFile(file);
check("a <template> inside it, and one inside that, close their own; the outer </template> ends it", names(extract.nodes).join() == "Card" && file.slice(extract.end) == "</template>\n<style scoped>p { color: red }</style>", file.slice(extract.end, extract.end + 20));
file = "<template><Card><Template #a>x</Template></Card></template>";
extract = inFile(file);
check("<Template>, the artefact, isn't counted: </Template> closes it, </template> ends the template", names(extract.nodes).join() == "Card" && extract.nodes[0].children[0].startTag.tagName == "Template" && extract.end == file.lastIndexOf("</template>"));
file = '<template><p title="</template>">{{ "</template>" }}<!-- </template> --></p></template>';
extract = inFile(file);
check("a </template> in an attribute, an expression or a comment doesn't end it", names(extract.nodes).join() == "p" && extract.end == file.lastIndexOf("</template>"));
file = "<template>\n</template  >";
extract = inFile(file);
check("an empty template; the end tag may have spaces before its >", extract.nodes.length == 1 && extract.nodes[0].type == "text" && extract.end == 11);
check("the lexer stops before the end tag, leaving it unread", TemplateLexer.exec("<template><i></i></template>!", { start: 10, terminator: "template" }).map(token => token.type).join() == "startTag,tagCap,endTag");

// ---------- Mistakes ----------
let error = caught(() => inFile("<template>\n  <p>Hi\n"));
check("no </template>: the template is missing it, from where it starts", error instanceof ParseError && error.message == "The template is missing its closing </template> (line 1, column 11).", error?.message);
error = caught(() => inFile("<template>\n  <div>\n    <p>Hi</p>\n</template>"));
check("a tag left open when the template ends: where it opens", error?.message == "<div> is never closed (line 2, column 3).", error?.message);
error = caught(() => inFile("<template>\n  <p></b>\n</template>"));
check("…and the parser's other mistakes, at their line and column in the file", error?.message == "Expected </p> but found </b> (line 2, column 6).", error?.message);

// ---------- Without a terminator, as before ----------
check("a template string reads to its end, as it always has", names(TemplateParser.exec("<p></p><i></i>").nodes).join() == "p,i");
error = caught(() => TemplateParser.exec("<p></p></template>"));
check("…where a stray </template> is a mistake", error?.message == "Unexpected </template> (line 1, column 8).", error?.message);
const fileLike = "<template><b></b></template>";
check("the same source with and without a terminator are cached apart: with one it's a template, without it's a mistake", TemplateParser.exec(fileLike, { start: 10, terminator: "template" }) === TemplateParser.exec(fileLike, { start: 10, terminator: "template" }) && caught(() => TemplateParser.exec(fileLike, { start: 10 }))?.message == "Unexpected </template> (line 1, column 18).");

check("no warnings or errors", !warnings.length && !errors.length, [...warnings, ...errors].join(" | "));
