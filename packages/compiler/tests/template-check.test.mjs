// How the view mana-tsc checks holds a template (F17): its expressions, read against the component's
// context, as TypeScript a person might have written. What's generated, not what TypeScript makes of it:
// the mana package's typecheck tests run that.
import { check } from "@mana-js/testing/check";

const { compile } = await import("@mana-js/compiler");
const { scriptModule } = await import("#internal/setup");
const { references } = await import("#internal/template-check");

const view = (template, script = "") => scriptModule(compile(`<template>${template}</template>${script}`, { file: "A.mana" }), "offsets")?.code ?? "";
const setup = template => view(template, `<script setup lang="ts">import Card from "./Card.mana";\nconst items = [1];\n</script>`);
const has = (code, ...parts) => parts.every(part => code.includes(part));

// ---------- The names an expression uses ----------
const expression = source => compile(`<template><p>{{ ${source} }}</p></template>`, { file: "A.mana" }).extract.template.nodes[0].children[0].value.node;
const free = (source, scope = []) => references(expression(source), new Set(scope)).map(reference => reference.identifier.name + (reference.shorthand ? ":" : "")).join();

check("references: the names an expression reads, not properties, keys or its own parameters", free("a.b + c[d] + { e: f, g, [h]: 1 } + ((i, { j }) => i + j + k)") == "a,c,d,f,g:,h,k", free("a.b + c[d] + { e: f, g, [h]: 1 } + ((i, { j }) => i + j + k)"));
check("…minus the names in scope: m-for's aliases, `$event`", free("item.label + $event + total", ["item", "$event"]) == "total");

// ---------- What the view holds ----------
check("only the view: what the build compiles has no checks", !scriptModule(compile(`<template><p>{{ a }}</p></template><script setup lang="ts">const a = 1;</script>`, { file: "A.mana" }), "lines").code.includes("__manaTemplate"));
check("each name read from the context: `__ctx.items`, a shorthand as `items: __ctx.items`; globals as they are", has(setup("<p>{{ items.length }} {{ { items } }} {{ Math.max(1) }}</p>"), "(__ctx.items.length);", "({ items: __ctx.items });", "(Math.max(1));"));
check("m-for: a loop over __manaEach(), its aliases its entries", has(setup(`<i m-for="(item, index) in items">{{ item + index }}</i>`), "for(const [item, index] of __manaEach(__ctx.items)) {", "(item + index);"));
check("m-if, m-else-if, m-else: if blocks", has(setup(`<i m-if="items">a</i><b m-else-if="items.length">b</b><u m-else>c</u>`), "if(__ctx.items) {", "else if(__ctx.items.length) {", "else {"));
check("a component: its tag's binding, its props checked, static ones as strings and bare ones as true; key and ref left out", has(setup(`<Card title="Hi" open :count="items.length" key="k" ref="r" />`), "const __manaTag = __ctx.Card;", `__manaCheckProps(__manaTag, { "title": "Hi", "open": true, "count": (__ctx.items.length), });`));
check("…a tag it doesn't import: looked up by name, an error when nothing has it", has(setup("<Nope />"), `const __manaTag = __manaComponent("Nope");`));
check("…a tag an element goes by, or a custom element's: a component only if one is registered", has(setup("<Button /><date-picker />"), `__manaMaybeComponent("Button")`, `__manaMaybeComponent("DatePicker")`));
check("<svg> and the SVG tags inside it are elements, a component inside it isn't; <foreignObject>'s children are HTML", (code => !code.includes(`"Svg"`) && !code.includes(`"Rect"`) && code.includes("__ctx.Card") && code.includes(`__manaComponent("Text")`))(setup(`<svg><rect :x="items[0]" /><Card /><foreignObject><text /></foreignObject></svg>`)));
check("events: a function passed as it is; statements where they stand, given `$event` only when they use it", has(setup(`<Card @close="items.pop" @open="items.push(1)" @save="items.push($event)" /><input @input="items.push($event.target.value)">`), `__manaOn(__manaTag, "close", (__ctx.items.pop));`, "{\n__ctx.items.push(1);\n}", `{\nconst $event = __manaEventOf(__manaTag, "save");\n__ctx.items.push($event);\n}`, `const $event = __manaElementEventOf("input", "input");`));
check("…statements that return: in a function of their own", has(setup(`<button @click="if(items.length) return; items.push(1)" />`), "void (() => {\nif(__ctx.items.length) return; __ctx.items.push(1);\n});"));
check("…a DOM listener that's a function: given the element's tag, for the event's targets", has(setup(`<button @click="items.pop" />`), `__manaOnElement("click", "button", (__ctx.items.pop));`));
check("a prop given twice, as class and :class: checked once, the repeat's expression on its own", has(setup(`<Card class="a" :class="{ b: items }" />`), `"class": "a", });\n({ b: __ctx.items });`));
check("m-model: its target written, so it must be writable", has(setup(`<input m-model="items">`), "__ctx.items = __ctx.items;"));
check("a slot's props: a name, any for now", has(setup(`<Card m-slot="slot">{{ slot.x }}</Card>`), "{ const slot = __manaSlotProps();", "(slot.x);"));
check("a plain TypeScript script: typed by its default export", has(view("<p>{{ a }}</p>", `<script lang="ts">export default { setup: () => ({ a: 1 }) };</script>`), "const __manaDefault = {", "__ctx: __ManaComponentContext<typeof __manaDefault>"));
check("a template alone: no bindings or props", has(view("<p>{{ $attrs.id }}</p>"), "export default {};", "(__ctx.$attrs.id);"));
check("JavaScript isn't checked", !view("<p>{{ a }}</p>", `<script setup>const a = 1;</script>`).includes("__manaTemplate") && !view("<p>{{ a }}</p>", `<script>export default {};</script>`).includes("__manaTemplate"));
