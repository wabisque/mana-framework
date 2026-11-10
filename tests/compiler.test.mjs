import { check } from "./support/check.mjs";

// No DOM on purpose: the compiler runs at build time, in Node (F5).
const warnings = [], errors = []; console.warn = m => warnings.push(m); console.error = (m, e) => errors.push(`${m} ${e?.message ?? ""}`);
const { compile, CompileError } = await import("@ighx/mana/compiler");
const root = await import("@ighx/mana");
const { isHTMLTag } = await import("#internal/element");
const failure = (source, file = "src/Card.mana") => { try { compile(source, { file }); return null; } catch(error) { return error; } };
const message = source => failure(source)?.message ?? "no error";

// ---------- Reading a file (F1) ----------
const card = `<!-- A card. -->
<script lang="ts">
import { defineComponent } from "@ighx/mana";

export default defineComponent({ name: "Card" });
</script>

<template>
  <section class="card">
    <h2>{{ title }}</h2>
    <Slot />
  </section>
</template>

<style>
.card { padding: 16px; }
</style>
<style scoped>
h2 { margin: 0; }
</style>
`;
const compiled = compile(card, { file: "src/components/Card.mana" });
check("a file: its path, template, script and styles, in any order, with comments and space between", compiled.file == "src/components/Card.mana" && compiled.template.source == "\n  <section class=\"card\">\n    <h2>{{ title }}</h2>\n    <Slot />\n  </section>\n" && compiled.script?.lang == "ts" && compiled.script.source.includes("defineComponent({ name: \"Card\" })") && compiled.styles.map(style => `${style.scoped}:${style.source.trim()}`).join(" | ") == "false:.card { padding: 16px; } | true:h2 { margin: 0; }", JSON.stringify(compiled.styles));
check("…each block's content where it is in the file", card.slice(compiled.template.start, compiled.template.end) == compiled.template.source && card.slice(compiled.script.start, compiled.script.end) == compiled.script.source && compiled.styles.every(style => card.slice(style.start, style.end) == style.source));
check("…the template parsed where it is: its nodes, their offsets the file's", compiled.template.nodes.find(node => node.type == "element")?.startTag.start == card.indexOf("<section"));
check("…and checked: <section> an element, <Slot> the artefact", compiled.template.nodes.find(node => node.type == "element")?.children.some(node => node.type == "artefact"));
check("a script without lang is JavaScript; no script, no styles is fine", compile("<template><p>Hi</p></template><script>export default {};</script>", { file: "a.mana" }).script?.lang == "js" && compile("<template><p>Hi</p></template>", { file: "b.mana" }).script === null && compile("<template><p>Hi</p></template>", { file: "b.mana" }).styles.length == 0);
check("the script is its text, not read: < and > in it don't count", compile("<template><i></i></template><script lang=\"ts\">const a: Array<string> = []; if(1 < 2) {}</script>", { file: "c.mana" }).script?.source == "const a: Array<string> = []; if(1 < 2) {}");
check("each version of a file is parsed afresh, not cached", compile(card, { file: "x.mana" }).template !== compile(card, { file: "x.mana" }).template);

// ---------- Mistakes, at file:line:col (F2) ----------
let error = failure("<template>\n  <div>\n    <p></b>\n  </div>\n</template>", "src/views/Broken.mana");
check("a template's mistake: a CompileError at its file, line and column", error instanceof CompileError && error.message == "src/views/Broken.mana:3:8: Expected </p> but found </b>." && error.file == "src/views/Broken.mana" && error.line == 3 && error.column == 8 && error.description == "Expected </p> but found </b>", error?.message);
check("…an expression's", message("<script lang=\"ts\">\nexport default {};\n</script>\n<template>\n  <p :title=\"a +\">x</p>\n</template>") == "src/Card.mana:5:17: Expected an expression.", message("<script lang=\"ts\">\nexport default {};\n</script>\n<template>\n  <p :title=\"a +\">x</p>\n</template>"));
check("…a directive's", message("<template>\n  <Panel>\n    <p m-else>x</p>\n  </Panel>\n</template>") == "src/Card.mana:3:8: m-else doesn't follow an m-if or m-else-if.", message("<template>\n  <Panel>\n    <p m-else>x</p>\n  </Panel>\n</template>"));
check("no template", message("<script>export default {};</script>") == "src/Card.mana:1:1: A .mana file needs a <template>.");
check("two templates", message("<template><p></p></template>\n<template><i></i></template>") == "src/Card.mana:2:1: A .mana file has one <template>.");
check("two scripts", message("<template><p></p></template>\n<script></script>\n<script></script>") == "src/Card.mana:3:1: A .mana file has at most one <script>.");
check("a template's attribute", message("<template lang=\"pug\"><p></p></template>") == "src/Card.mana:1:11: <template> takes no attributes.", message("<template lang=\"pug\"><p></p></template>"));
check("a script's language", message("<template><p></p></template><script lang=\"coffee\"></script>") == "src/Card.mana:1:37: <script lang=\"coffee\"> isn't supported: use lang=\"ts\", or leave lang out for JavaScript.", message("<template><p></p></template><script lang=\"coffee\"></script>"));
check("<script setup>, which waits for stage 3", message("<template><p></p></template>\n<script setup lang=\"ts\"></script>") == "src/Card.mana:2:9: <script setup> isn't supported yet: export the definition with defineComponent().");
check("a script's other attribute", message("<template><p></p></template><script async></script>") == "src/Card.mana:1:37: <script> takes only lang=\"ts\", not \"async\".");
check("a style's language, or a value on scoped", message("<template><p></p></template><style lang=\"scss\"></style>") == "src/Card.mana:1:36: <style> takes only scoped, not \"lang\"." && message("<template><p></p></template><style scoped=\"yes\"></style>") == "src/Card.mana:1:36: scoped takes no value.", message("<template><p></p></template><style lang=\"scss\"></style>"));
check("values are quoted, as in templates", message("<template><p></p></template><script lang=ts></script>") == "src/Card.mana:1:42: Values must be quoted.", message("<template><p></p></template><script lang=ts></script>"));
check("anything between blocks but space and comments", message("<template><p></p></template>\nstray text") == "src/Card.mana:2:1: Expected a <template>, <script> or <style> block." && message("<div></div>") == "src/Card.mana:1:1: Expected a <template>, <script> or <style> block.");
check("a block without its end tag", message("<template><p></p></template>\n<style>\np {}") == "src/Card.mana:2:1: The <style> block is missing its </style>." && message("<template>\n  <p>Hi</p>\n") == "src/Card.mana:1:11: The template is missing its closing </template>.", message("<template>\n  <p>Hi</p>\n"));
check("an unclosed comment", message("<!-- note\n<template></template>") == "src/Card.mana:1:1: Unclosed comment.");

// ---------- Native tags, without a DOM (C1, revised) ----------
check("HTML's tags are a list: today's and the obsolete ones browsers keep", ["section", "search", "selectedcontent", "h6", "center", "marquee", "tt", "template"].every(isHTMLTag));
check("…not unknown ones, custom names or components", !["blink", "keygen", "logo", "text-field", "Button", "fencedframe", "svg"].some(isHTMLTag));

// ---------- The package ----------
check("the compiler is at @ighx/mana/compiler, not in the package's root, which a browser loads", typeof compile == "function" && !("compile" in root) && !("CompileError" in root));
check("it ran with no DOM", typeof document == "undefined" && typeof window == "undefined");

check("no warnings or errors", !warnings.length && !errors.length, [...warnings, ...errors].join(" | "));
