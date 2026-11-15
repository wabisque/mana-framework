/*
 * Custom elements in a template (found writing the guide, N6): an unknown tag warns, so a misspelt
 * component shows up, but one the page has defined with customElements.define() is meant as it is.
 */
import { check } from "@mana-js/testing/check";
import { useDom } from "@mana-js/testing/dom";

const w = useDom('<main id="app"></main>');

const warnings = []; console.warn = m => warnings.push(m);
const { createApp } = await import("@mana-js/runtime");

w.customElements.define("star-rating", class extends w.HTMLElement {});

createApp({
  template: `<star-rating value="4"></star-rating><Star-Rating></Star-Rating><later-widget></later-widget><text-feild></text-feild>`,
}).mount("#app");

const html = w.document.querySelector("#app").innerHTML;

check("a defined custom element is built", html.startsWith('<star-rating value="4"></star-rating>'), html);
check("…as an instance of its class", w.document.querySelector("star-rating") instanceof w.customElements.get("star-rating"));
check("a defined custom element doesn't warn, however it's cased", !warnings.some(warning => /star-rating/i.test(warning)), warnings.join(" | "));
check("one defined only later still warns", warnings.some(warning => warning.includes("<later-widget>")), warnings.join(" | "));
check("a misspelt component still warns", warnings.some(warning => warning.includes("<text-feild>")), warnings.join(" | "));
