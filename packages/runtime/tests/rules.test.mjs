import { check } from "@mana-js/testing/check";
import { useDom } from "@mana-js/testing/dom";

const w = useDom('<main id="app"></main>');

const warnings = [], errors = []; console.warn = m => warnings.push(m); console.error = (m, e) => errors.push(`${m} ${e?.message ?? ""}`);
const { createApp } = await import("@mana-js/runtime"); const { ref, reactive } = await import("@mana-js/reactivity");
const { TemplateParser } = await import("@mana-js/parser"); const fs = await import("node:fs");

const err = (src) => { try { TemplateParser.exec(src); return "ok"; } catch(e) { return e.message; } };
const is = (l, src, expected) => { const got = err(src); check(l, got == expected, got); };
is("group: m-if + m-else", `<p m-if="a" m-else></p>`, "m-else can't share a tag with m-if (line 1, column 13).");
is("group: m-else-if + m-if (label kebab-cased)", `<p m-else-if="a" m-if="b"></p>`, "m-if can't share a tag with m-else-if (line 1, column 18).");
is("repeat: :title twice", `<p :title="a" :title="b"></p>`, `m-bind:title repeats m-bind:title earlier on the same tag (line 1, column 15).`);
is("repeat: m-bind:title and :title", `<p m-bind:title="a" :title="b"></p>`, `m-bind:title repeats m-bind:title earlier on the same tag (line 1, column 21).`);
is("repeat: plain title + :title", `<p title="a" :title="b"></p>`, `m-bind:title repeats "title" earlier on the same tag (line 1, column 14).`);
is("repeat: plain attribute twice", `<p id="a" id="b"></p>`, `"id" repeats "id" earlier on the same tag (line 1, column 11).`);
is("repeat: @click twice", `<p @click="a" @click="b"></p>`, `m-on:click repeats m-on:click earlier on the same tag (line 1, column 15).`);
is("@keyup.once and @keyup.capture may share a tag (key modifiers wait for C8)", `<p @keyup.once="a" @keyup.capture="b"></p>`, "ok");
is("@click and @click.once differ by modifiers", `<p @click="a" @click.once="b"></p>`, "ok");
is("modifier order doesn't matter", `<p @click.prevent.stop="a" @click.stop.prevent="b"></p>`, `m-on:click repeats m-on:click earlier on the same tag (line 1, column 28).`);
is("modifiers don't count for m-bind", `<p :title="a" m-bind:title="b"></p>`, `m-bind:title repeats m-bind:title earlier on the same tag (line 1, column 15).`);
is("repeat: custom directive twice", `<p m-focus m-focus></p>`, `m-focus repeats m-focus earlier on the same tag (line 1, column 12).`);
is("repeat: m-if twice (group catches it first)", `<p m-if="a" m-if="b"></p>`, "m-if can't share a tag with m-if (line 1, column 13).");
is("merge: class + :class allowed", `<p class="a" :class="b"></p>`, "ok");
is("merge: style + :style allowed", `<p style="a" :style="b"></p>`, "ok");
is("but :class twice is a repeat", `<p :class="a" :class="b"></p>`, `m-bind:class repeats m-bind:class earlier on the same tag (line 1, column 15).`);
is("different arguments are fine", `<p :title="a" :id="b" @click="c" @input="d"></p>`, "ok");
is(":constructor isn't mistaken for a merger", `<p constructor="a" :constructor="b"></p>`, `m-bind:constructor repeats "constructor" earlier on the same tag (line 1, column 20).`);
is("m-model host message uses the label", `<div m-model="a"></div>`, "m-model isn't supported on <div> (line 1, column 6).");
check("the Ledger templates still parse", ["App", "views/SignIn", "views/Register", "components/TextField", "components/Button", "components/AppLogo"].map(f => err(fs.readFileSync(new URL(`./fixtures/${f.split("/").pop()}.ts`, import.meta.url), "utf8").match(/\/\* HTML \*\/\s*`([\s\S]*?)`/)[1])).join() == "ok,ok,ok,ok,ok,ok");
is("camelCase argument read whole", `<p :viewBox="a" :view-box="b"></p>`, "ok");
// runtime
{ const on = ref(true), size = ref(12), st = ref(null), dash = ref("4px");
  const C = { setup() { return { on, size, st, dash, gap: "--gap" }; }, template: `<div><p style="color: red;" :style="{ fontSize: size + 'px', display: on ? null : 'none', '--gap': dash }"></p><i :style="st"></i><b :aria-busy="on" :data-count="size" :viewBox="size"></b><u class=" x " :class="{ y: on }"></u></div>` };
  // numbers aren't parsed yet, so size + 'px' gives "12px" via the ref
  const a = createApp(C); a.mount("#app");
  const p = document.querySelector("#app p"), i = document.querySelector("#app i"), b = document.querySelector("#app b"), u = document.querySelector("#app u");
  check("style: written then bound, camelCase -> kebab, null left out, custom property kept", p.getAttribute("style") == "color: red; font-size: 12px; --gap: 4px;", p.getAttribute("style"));
  on.value = false; check("style: reactive", p.getAttribute("style") == "color: red; font-size: 12px; --gap: 4px; display: none;", p.getAttribute("style"));
  check(":style null with no written style removes the attribute", !i.hasAttribute("style"));
  st.value = ["color: blue;", { fontSize: "2px" }]; check(":style array of string and object", i.getAttribute("style") == "color: blue; font-size: 2px;", i.getAttribute("style"));
  check(":aria-busy keeps its name (argument as written)", b.getAttribute("aria-busy") == "false" && b.getAttribute("data-count") == "12", b.outerHTML);
  check(":viewBox keeps its case on the binding", b.getAttribute("viewBox") == "12" || b.getAttribute("viewbox") == "12", b.outerHTML);
  check("class: written (normalised) then bound", u.className == "x", u.className); on.value = true; check("class: reactive", u.className == "x y", u.className);
  a.unmount(); }
