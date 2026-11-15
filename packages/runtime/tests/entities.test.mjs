import { check } from "@mana-js/testing/check";
import { useDom } from "@mana-js/testing/dom";

const w = useDom('<main id="app"></main>');

const warnings = [], errors = []; console.warn = m => warnings.push(m); console.error = (m, e) => errors.push(`${m} ${e?.message ?? ""}`);
const { createApp } = await import("@mana-js/runtime"); const { ref, watch, onWatcherCleanup } = await import("@mana-js/reactivity");

const take = () => warnings.splice(0).join(" | ");
const mount = (definition) => { const el = document.body.appendChild(document.createElement("div")); createApp(definition).mount(el); return el; };

// R11: text, attribute values and directive values are decoded as the browser decodes HTML.
let el = mount({ setup: () => ({}), template: `<p>Tom &amp; Jerry &copy; &#169; &#x41; &lt;b&gt;</p>` });
check("text: named, decimal and hex references, and &lt;b&gt; stays text", el.querySelector("p").textContent == "Tom & Jerry © © A <b>" && !el.querySelector("b"), el.innerHTML);

el = mount({ setup: () => ({}), template: `<a title="&quot;hi&quot; &amp; bye" href="/find?a=1&copy=2&amp;b=3">x</a>` });
const a = el.querySelector("a");
check("an attribute's value is decoded", a.getAttribute("title") == `"hi" & bye`);
check("…by an attribute's rules: a legacy &copy before = stays as written", a.getAttribute("href") == "/find?a=1&copy=2&b=3", a.getAttribute("href"));

el = mount({ setup: () => ({ image: "x.png" }), template: `<div :style="'background-image: url(&quot;' + image + '&quot;)'"></div>` });
check("a directive's value is decoded before it's parsed (the :style from R11's question)", el.firstElementChild.getAttribute("style")?.includes(`url("x.png")`), el.firstElementChild.getAttribute("style"));

const busy = ref(false);
el = mount({ setup: () => ({ busy, ok: true }), template: `<button :disabled="busy &amp;&amp; ok" :title="&quot;Save&quot;">{{ 1 &lt; 2 ? "lt" : "ge" }}</button>` });
const button = el.querySelector("button");
check("&amp;&amp; in a binding is &&, and stays live", !button.disabled && (busy.value = true, button.disabled));
check("a whole value written as &quot;…&quot; is a string", button.title == "Save");
check("an interpolation is decoded as text: {{ 1 &lt; 2 }}", button.textContent == "lt");

el = mount({ setup: () => ({ a: 1, b: 2 }), template: `<p :title="a && b">{{ a && b }} {{ a&&b }}</p>` });
check("a plain && (no reference) parses where it is, as before", el.querySelector("p").title == "2" && el.textContent.trim() == "2 2");

const Label = { name: "Label", props: { text: { type: String } }, setup: () => ({}), template: `<span>{{ text }}</span>` };
el = mount({ components: { Label }, setup: () => ({}), template: `<Label text="Fish &amp; chips" />` });
check("a plain prop's value is decoded", el.textContent == "Fish & chips");

el = mount({ setup: () => ({}), template: `<p>a&nbsp;b</p>` });
check("&nbsp; is U+00A0", el.textContent == "a b");

let threw = null;
try { mount({ setup: () => ({ x: false }), template: `<p m-if="x">a</p>&nbsp;<p m-else>b</p>` }); } catch(e) { threw = e.message; }
check("a decoded &nbsp; between branches isn't whitespace: it ends the chain", threw != null || errors.length > 0, threw ?? errors.join(" | "));
errors.length = 0;

// The case R11 really fixes: an in-DOM template, read back through innerHTML, where the browser writes & as &amp; and < as &lt;.
const host = document.body.appendChild(document.createElement("div"));
host.innerHTML = `<button :disabled="busy && !ready" @click="count = count + 1">{{ count < 2 ? "few" : "many" }} &amp; more</button>`;
check("(the browser serialises it with references)", host.innerHTML.includes("&amp;&amp;") && host.innerHTML.includes("&lt;"), host.innerHTML);
const count = ref(0), ready = ref(true);
createApp({ setup: () => ({ busy: true, ready, count }) }).mount(host);
const inDom = host.querySelector("button");
check("an in-DOM template's && and < work", !inDom.disabled && inDom.textContent == "few & more", inDom.outerHTML);
inDom.click(); inDom.click();
check("…and stay live", inDom.textContent == "many & more" && (ready.value = false, inDom.disabled));

// A syntax error after a reference still reports.
threw = null;
try { mount({ setup: () => ({}), template: `<p :title="&quot;a&quot; +">x</p>` }); } catch(e) { threw = e.message; }
check("a broken decoded value still throws", threw != null, threw);

// onWatcherCleanup() (R15's leftover)
const token = ref("a"); const log = [];
const stop = watch(token, value => { log.push(`run ${value}`); onWatcherCleanup(() => log.push(`undo ${value}`)); });
token.value = "b"; token.value = "c"; stop();
check("onWatcherCleanup(): undone before the next run and when the watch stops", log.join(", ") == "run b, undo b, run c, undo c", log.join(", "));
const both = []; const stop2 = watch(token, (value, _old, onCleanup) => { onCleanup(() => both.push("one")); onWatcherCleanup(() => both.push("two")); });
token.value = "d"; token.value = "e";
check("…alongside onCleanup(): the last registered wins, as with onCleanup() twice", both.join(",") == "two", both.join(","));
stop2();
onWatcherCleanup(() => {});
check("outside a watch callback it warns", take().includes("onWatcherCleanup() only works while a watch callback runs"));
onWatcherCleanup(() => {}, true);
check("…unless failSilently", !take());
const stop3 = watch(token, async () => { await null; onWatcherCleanup(() => {}); });
token.value = "f"; await new Promise(r => setTimeout(r, 0));
check("after an await it's outside: it warns", take().includes("onWatcherCleanup()"));
stop3();
const inner = []; const other = ref(0);
const stop4 = watch(token, value => { other.value++; onWatcherCleanup(() => inner.push(`outer ${value}`)); });
const stop5 = watch(other, value => onWatcherCleanup(() => inner.push(`inner ${value}`)));
token.value = "g"; token.value = "h"; stop4(); stop5();
check("a watch triggered inside another's callback doesn't take its cleanup", inner.join(", ") == "outer g, inner 1, outer h, inner 2", inner.join(", "));

check("no errors", !errors.length, errors.join(" | "));
