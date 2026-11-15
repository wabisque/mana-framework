import { check } from "@mana-js/testing/check";
import { useDom } from "@mana-js/testing/dom";

const w = useDom('<main id="app"></main>', { url: "http://ledger.test/" });

const warnings = [], errors = []; console.warn = m => warnings.push(m); console.error = (m, e) => errors.push(`${m} ${e?.message ?? ""}`);
const { createApp } = await import("@mana-js/runtime"); const { ref } = await import("@mana-js/reactivity");

const SVG = "http://www.w3.org/2000/svg", HTML = "http://www.w3.org/1999/xhtml";
const months = ref([{ m: "May", v: 40 }, { m: "Jun", v: 70 }]), highlight = ref(false), clicked = [];
const Bar = { props: { x: { type: Number }, h: { type: Number } }, template: `<rect class="bar" :x="x" :y="100 - h" width="20" :height="h" />` };
const Chart = { components: { Bar }, setup() { return { months, highlight, clicked }; }, template: `
<div id="host">
  <svg viewBox="0 0 200 100" role="img" :class="{ on: highlight }">
    <defs><linearGradient id="g"><stop offset="0" stop-color="#000" /></linearGradient></defs>
    <g m-for="(month, index) in months" :key="month.m">
      <Bar :x="index * 30" :h="month.v" @click="clicked.push(month.m)" />
      <text :x="index * 30" y="98">{{ month.m }}</text>
    </g>
    <line m-if="highlight" x1="0" x2="200" y1="50" y2="50" style="stroke-width: 2px" />
    <foreignObject width="100" height="20"><p class="html">html again</p></foreignObject>
  </svg>
  <p class="after">after</p>
</div>` };
createApp(Chart).mount("#app");
const svg = document.querySelector("#host > svg");
check("<svg> is an SVG element, with viewBox kept as written", svg?.namespaceURI == SVG && svg.getAttribute("viewBox") == "0 0 200 100", svg?.outerHTML.slice(0, 80));
check("its children are SVG elements: g, text, defs, and camelCase linearGradient", [...svg.querySelectorAll("g, text, defs, stop")].every(e => e.namespaceURI == SVG) && svg.querySelector("linearGradient")?.namespaceURI == SVG && svg.querySelector("linearGradient")?.tagName == "linearGradient", svg.innerHTML.slice(0, 120));
const bars = svg.querySelectorAll("rect.bar");
check("a component used inside <svg> renders SVG (its own template has no <svg>)", bars.length == 2 && bars[0].namespaceURI == SVG && bars[1].getAttribute("height") == "70" && bars[1].getAttribute("y") == "30", [...bars].map(b => b.outerHTML).join());
check("text interpolates", [...svg.querySelectorAll("text")].map(t => t.textContent).join() == "May,Jun");
bars[1].dispatchEvent(new w.Event("click"));
check("listeners work on SVG elements (through fallthrough to the component root)", clicked.join() == "Jun");
months.value = [...months.value, { m: "Jul", v: 90 }];
check("m-for adds SVG rows", svg.querySelectorAll("rect.bar").length == 3 && svg.querySelectorAll("rect.bar")[2].namespaceURI == SVG);
highlight.value = true;
const line = svg.querySelector("line");
check("m-if adds an SVG element; class and style work on SVG", line?.namespaceURI == SVG && svg.classList.contains("on") && line.style.strokeWidth == "2px", line?.outerHTML);
check("<foreignObject>'s children are HTML again", svg.querySelector("foreignObject")?.namespaceURI == SVG && svg.querySelector("p.html")?.namespaceURI == HTML);
check("after the <svg>, HTML again", document.querySelector("p.after")?.namespaceURI == HTML);
check("no warnings (no 'not a registered component' for SVG tags)", !warnings.length && !errors.length, [...warnings, ...errors].join(" | "));
const Bad = { template: `<svg><circle r="5" /><blob /></svg>` };
document.body.insertAdjacentHTML("beforeend", '<main id="two"></main>');
warnings.length = 0;
createApp(Bad).mount("#two");
const two = document.getElementById("two");
check("a tag that isn't an SVG element, inside <svg>, isn't made SVG, and says so", two.querySelector("circle")?.namespaceURI == SVG && two.querySelector("blob")?.namespaceURI == HTML && warnings.some(m => m.includes("<blob> isn't an SVG element")), warnings.join(" | "));
