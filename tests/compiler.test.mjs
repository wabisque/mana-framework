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
check("a file: its path, and what its template, script and styles ship as, in any order, with comments and space between", compiled.file == "src/components/Card.mana" && compiled.template == "\n  <section class=\"card\">\n    <h2>{{ title }}</h2>\n    <Slot />\n  </section>\n" && compiled.script?.lang == "ts" && compiled.script.source.includes("defineComponent({ name: \"Card\" })") && compiled.styles.length == 2 && compiled.styles[0] == "\n.card { padding: 16px; }\n", JSON.stringify(compiled.styles));
check("…and the file as read: each block where it is", card.slice(compiled.extract.template.start, compiled.extract.template.end) == compiled.template && card.slice(compiled.script.start, compiled.script.end) == compiled.script.source && compiled.extract.styles.every(style => card.slice(style.start, style.end) == style.source) && compiled.extract.styles.map(style => style.scoped).join() == "false,true");
check("…the template parsed where it is: its nodes, their offsets the file's", compiled.extract.template.nodes.find(node => node.type == "element")?.startTag.start == card.indexOf("<section"));
check("…and checked: <section> an element, <Slot> the artefact", compiled.extract.template.nodes.find(node => node.type == "element")?.children.some(node => node.type == "artefact"));
check("a script without lang is JavaScript; no script, no styles is fine", compile("<template><p>Hi</p></template><script>export default {};</script>", { file: "a.mana" }).script?.lang == "js" && compile("<template><p>Hi</p></template>", { file: "b.mana" }).script === null && compile("<template><p>Hi</p></template>", { file: "b.mana" }).styles.length == 0);
check("the script is its text, not read: < and > in it don't count", compile("<template><i></i></template><script lang=\"ts\">const a: Array<string> = []; if(1 < 2) {}</script>", { file: "c.mana" }).script?.source == "const a: Array<string> = []; if(1 < 2) {}");
check("each version of a file is parsed afresh, not cached", compile(card, { file: "x.mana" }).extract.template !== compile(card, { file: "x.mana" }).extract.template);

// ---------- Scoped styles (F3) ----------
const { fileMark } = await import("#internal/compiler");
check("a scoped style gives the component its mark: data-m- and a hash of its path", /^data-m-[0-9a-f]{8}$/.test(compiled.mark ?? "") && compiled.mark == fileMark("src/components/Card.mana"), compiled.mark);
check("…the same each time and on every machine, and another file's is another", fileMark("src/components/Card.mana") == compiled.mark && fileMark("src\\components\\Card.mana") == compiled.mark && fileMark("src/components/Cart.mana") != compiled.mark && fileMark("src/views/Card.mana") != compiled.mark);
check("…the scoped style rewritten to reach only its elements; the global one as written", compiled.styles[1] == `\nh2[${compiled.mark}] { margin: 0; }\n` && compiled.styles[0] == "\n.card { padding: 16px; }\n", compiled.styles[1]);
check("no scoped style, no mark", compile("<template><p></p></template><style>p { color: red }</style>", { file: "d.mana" }).mark === null && compile("<template><p></p></template>", { file: "d.mana" }).mark === null);
const scoped = css => compile(`<template><p></p></template><style scoped>${css}</style>`, { file: "s.mana" });
const rewritten = css => { const { mark, styles } = scoped(css); return styles[0]?.replaceAll(mark, "M"); };
check("the mark on each selector's last part, before a pseudo-element", rewritten(".card h2::before, a > b + c ~ d { }") == ".card h2[M]::before, a > b + c ~ d[M] { }" && rewritten("p:first-line, :hover, *, ::marker { }") == "p[M]:first-line, :hover[M], *[M], [M]::marker { }", rewritten(".card h2::before, a > b + c ~ d { }"));
check("…parentheses, brackets and strings kept whole", rewritten("a:not(.x, .y > z), [data-x='a b > c'] { }") == "a:not(.x, .y > z)[M], [data-x='a b > c'][M] { }", rewritten("a:not(.x, .y > z), [data-x='a b > c'] { }"));
check(":deep() reaches into child components: the mark on what's before it", rewritten(".card :deep(.title) { } .a:deep(.b) { } :deep(.x) .y { }") == ".card[M] .title { } .a[M] .b { } [M] .x .y { }", rewritten(".card :deep(.title) { } .a:deep(.b) { } :deep(.x) .y { }"));
check("inside @media, @supports, @container and @layer too; @keyframes, @font-face and statements as written", rewritten("@media (width < 640px) { .a { } @supports (display: grid) { .b { } } } @keyframes spin { to { rotate: 1turn } } @font-face { font-family: X } @import url(\"a.css\"); @layer base;") == "@media (width < 640px) { .a[M] { } @supports (display: grid) { .b[M] { } } } @keyframes spin { to { rotate: 1turn } } @font-face { font-family: X } @import url(\"a.css\"); @layer base;", rewritten("@media (width < 640px) { .a { } @supports (display: grid) { .b { } } }"));
check("declarations, and rules nested in a rule, as written; comments kept, except inside a selector, where CSS reads them as nothing", rewritten("/* a */ .a { color: red; .b { } } .c/* x */.d { content: \"}\" }") == "/* a */ .a[M] { color: red; .b { } } .c.d[M] { content: \"}\" }", rewritten("/* a */ .a { color: red; .b { } } .c/* x */.d { content: \"}\" }"));
const styleError = css => { try { scoped(css); return "no error"; } catch(error) { return error.message; } };
check("a style's mistakes at their file, line and column", styleError("\n.a { color: red") == "s.mana:2:4: The \"{\" is never closed." && styleError("\n\n.a { content: \"x }") == "s.mana:3:15: Unclosed string." && styleError("\n.a:deep( { }") == "s.mana:2:8: The \"(\" is never closed." && styleError(":deep() { }") == "s.mana:1:43: :deep() needs a selector." && styleError("color: red;") == "s.mana:1:43: Expected a rule: a selector, then its { … }." && styleError(".a } .b { }") == "s.mana:1:46: Unexpected \"}\"." && styleError(".a, { }") == "s.mana:1:46: Expected a selector.", styleError("\n.a { color: red"));
check("a global style isn't read, so it can't be wrong", compile("<template><p></p></template><style>.a { color: red</style>", { file: "g.mana" }).styles[0] == ".a { color: red");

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

// ---------- Modules, for Vite and Node (F5, F9) ----------
const { componentModule, filePart, partSource } = await import("@ighx/mana/compiler");
check("a file's module: its script's definition, with its template and mark; its styles imported by name", componentModule(compiled) == [
  'import definition from "./Card.mana?mana&type=script&lang.ts";',
  'import "./Card.mana?mana&type=style&index=0&lang.css";',
  'import "./Card.mana?mana&type=style&index=1&lang.css";',
  "",
  "export default {",
  "  ...definition,",
  `  template: ${JSON.stringify(compiled.template)},`,
  `  mark: "${compiled.mark}",`,
  "};",
  "",
].join("\n"), componentModule(compiled));
check("…a template alone: no script, no styles, no mark", componentModule(compile("<template><p>Hi</p></template>", { file: "src\\Plain.mana" })) == 'export default {\n  template: "<p>Hi</p>",\n};\n');
check("…a JavaScript script is lang.js", componentModule(compile("<template><p></p></template><script>export default {};</script>", { file: "a/Js.mana" })).startsWith('import definition from "./Js.mana?mana&type=script&lang.js";'));
check("a part's query: the script, a style, or nothing", JSON.stringify(filePart("mana&type=script&lang.ts")) == '{"type":"script"}' && JSON.stringify(filePart("import&mana&type=style&index=1&lang.css")) == '{"type":"style","index":1}' && filePart("") === null && filePart("type=script") === null && filePart("mana&type=style&index=x") === null && filePart("mana&type=other") === null);
check("a part's text: its lines the file's, blank lines first", partSource(compiled, { type: "script" }) == "\n" + compiled.script.source && partSource(compiled, { type: "style", index: 1 }) == "\n".repeat(card.slice(0, compiled.extract.styles[1].start).split("\n").length - 1) + compiled.styles[1] && partSource(compiled, { type: "style", index: 5 }) === null && partSource(compile("<template><p></p></template>", { file: "b.mana" }), { type: "script" }) === null);

// ---------- The Vite plugin (F5, F6) ----------
const { mana } = await import("@ighx/mana/vite");
const { fileMark: markOf } = await import("#internal/compiler");
const plugin = mana();
plugin.configResolved({ root: "/work/ledger" });
const at = "/work/ledger/src/components/Card.mana";
check("the plugin: named, run before Vite's own", plugin.name == "mana" && plugin.enforce == "pre");
check("…a file becomes its module, its mark from its path from the root", plugin.transform(card, at) == componentModule(compile(card, { file: "src/components/Card.mana" })) && plugin.transform(card, at).includes(markOf("src/components/Card.mana")));
check("…each part, which Vite reads as the file, becomes its text", plugin.transform(card, `${at}?import&mana&type=script&lang.ts`) == partSource(compiled, { type: "script" }) && plugin.transform(card, `${at}?mana&type=style&index=1&lang.css`).includes(`h2[${markOf("src/components/Card.mana")}]`));
check("…anything else is left to Vite", plugin.transform("export {}", "/work/ledger/src/main.ts") === null);
let viteError = null;
try { plugin.transform("<template>\n  <p></b>\n</template>", "/work/ledger/src/Broken.mana"); } catch(error) { viteError = error; }
check("…a mistake, as Vite shows it: the message, the file's id, and where", viteError?.message == "src/Broken.mana:2:6: Expected </p> but found </b>." && viteError.id == "/work/ledger/src/Broken.mana" && JSON.stringify(viteError.loc) == '{"file":"/work/ledger/src/Broken.mana","line":2,"column":6}', viteError?.message);
const modules = [{ id: at }, { id: `${at}?mana&type=script&lang.ts` }, { id: `${at}?mana&type=style&index=0&lang.css` }, { id: `${at}?mana&type=style&index=1&lang.css` }, { id: null }];
const update = text => plugin.handleHotUpdate({ file: at, modules, read: () => text });
check("saving with only a style changed: its style modules update in place (F6)", (await update(card.replace("margin: 0", "margin: 4px")))?.map(module => module.id).join() == `${at}?mana&type=style&index=0&lang.css,${at}?mana&type=style&index=1&lang.css`);
check("…anything else: the page reloads", await update(card.replace("<h2>", "<h3>").replace("</h2>", "</h3>")) === undefined && await update(card.replace("Card", "Tile")) === undefined);
check("…a mistake: the page reloads, and shows it", await update("<template><p></b></template>") === undefined);
check("…another kind of file is left to Vite", await plugin.handleHotUpdate({ file: "/work/ledger/src/main.ts", modules, read: () => "" }) === undefined);

// ---------- Native tags, without a DOM (C1, revised) ----------
check("HTML's tags are a list: today's and the obsolete ones browsers keep", ["section", "search", "selectedcontent", "h6", "center", "marquee", "tt", "template"].every(isHTMLTag));
check("…not unknown ones, custom names or components", !["blink", "keygen", "logo", "text-field", "Button", "fencedframe", "svg"].some(isHTMLTag));

// ---------- The package ----------
check("the compiler is at @ighx/mana/compiler, not in the package's root, which a browser loads", typeof compile == "function" && !("compile" in root) && !("CompileError" in root));
check("it ran with no DOM", typeof document == "undefined" && typeof window == "undefined");

check("no warnings or errors", !warnings.length && !errors.length, [...warnings, ...errors].join(" | "));
