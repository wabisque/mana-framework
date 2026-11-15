import { check } from "@mana-js/testing/check";
import { useDom } from "@mana-js/testing/dom";

const w = useDom('<main id="app"></main>');

const warnings = []; console.warn = m => warnings.push(m);
const { createApp } = await import("@mana-js/runtime"); const { ref } = await import("@mana-js/reactivity");

const on = ref(true), color = ref("red"), extra = ref({ "data-a": 1 }), spreadClass = ref("s1");
const C = { setup() { return { on, color, extra, spreadClass }; }, template: `<div>
  <p id="p" class="a  b" :class="{ a: false, c: on }" style="color: green; margin-top: 2px" :style="{ color, '--gap': '4px', fontWeight: on ? 'bold !important' : null }"></p>
  <q id="q" class="w" m-bind="extra" :class="spreadClass" :style="{ padding: on ? '1px' : null }"></q>
  <s id="s" :style="'background: url(&quot;data:image/png;base64,AAA&quot;)'"></s>
</div>` };
createApp(C).mount("#app");
const p = document.getElementById("p"), q = document.getElementById("q"), s = document.getElementById("s");
check("written class stays when bound turns it off; tokens split", [...p.classList].join() == "a,b,c", p.className);
check("custom property and !important", p.style.getPropertyValue("--gap") == "4px" && p.style.getPropertyPriority("font-weight") == "important", p.getAttribute("style"));
check("bound wins over written", p.style.color == "red" && p.style.marginTop == "2px", p.getAttribute("style"));
p.classList.add("external"); p.style.setProperty("transform", "scale(2)");
on.value = false;
check("class toggled off, external class kept", [...p.classList].join() == "a,b,external", p.className);
check("style dropped, external style kept", p.style.fontWeight == "" && p.style.transform == "scale(2)", p.getAttribute("style"));
color.value = null;
check("written declaration comes back when the binding stops setting it", p.style.color == "green", p.getAttribute("style"));
check("spread: written + spread class", [...q.classList].join() == "w,s1" && q.getAttribute("data-a") == "1", q.className);
spreadClass.value = "s2"; on.value = true;
check("spread: class swapped, style added", [...q.classList].join() == "w,s2" && q.style.padding == "1px", `${q.className} | ${q.getAttribute("style")}`);
extra.value = {}; on.value = false;
check("spread: style removed leaves no attribute; attr dropped", !q.hasAttribute("style") && !q.hasAttribute("data-a"), q.outerHTML);
check("url with ; inside parsed whole", s.style.backgroundImage.includes("base64,AAA"), s.getAttribute("style"));
check("no warnings", warnings.length == 0, warnings.join(" | "));
