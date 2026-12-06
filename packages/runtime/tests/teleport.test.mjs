import { check } from "@mana-js/testing/check";
import { useDom } from "@mana-js/testing/dom";

const w = useDom('<main id="app"></main><aside id="side"></aside>', { url: "http://ledger.test/" });

const warnings = []; console.warn = m => warnings.push(m);
const { createApp, provide, inject, injectionKey } = await import("@mana-js/runtime"); const { ref } = await import("@mana-js/reactivity");

const take = () => warnings.splice(0).join(" | ");
const THEME = injectionKey("theme");
const count = ref(1), show = ref(true), open = ref(true), where = ref("body"), off = ref(false);
const Badge = { setup() { return { theme: inject(THEME) }; }, template: `<b class="badge">{{ theme }}</b>` };
const Modal = { components: { Badge }, setup() { return { count, where, off }; }, template: `<section class="modal-host"><p class="here">host</p><Teleport :to="where" :disabled="off"><div class="modal" @click="count = count + 1">count {{ count }} <Badge /></div></Teleport></section>` };
const App = { components: { Modal }, setup() { provide(THEME, "dark"); return { show, open }; }, template: `<div id="root"><Modal m-if="show" /><Teleport to="#side"><i class="side" m-if="open">side</i></Teleport><Teleport to="#nowhere"><u class="lost">lost</u></Teleport></div>` };
createApp(App).mount("#app");
const root = document.getElementById("root"), side = document.getElementById("side");
const modal = () => document.querySelector(".modal");
check("children render at the end of the target, not where the tag stands", modal()?.parentNode === document.body && !root.querySelector(".modal") && root.querySelector(".modal-host").innerHTML.includes("<!--teleport-->"), modal()?.parentNode?.tagName);
check("they stay live and keep their component's bindings and provide/inject", modal()?.textContent.trim() == "count 1 dark");
modal().dispatchEvent(new w.Event("click"));
check("their listeners work", count.value == 2 && modal()?.textContent.includes("count 2"));
check("a selector target, with m-if inside", side.querySelector(".side") != null);
open.value = false;
check("…which still switches", side.querySelector(".side") == null && side.innerHTML == "<!--m-if-->", side.innerHTML);
check("a missing target renders in place, with a warning", root.querySelector(".lost") != null && take().includes('<Teleport to="#nowhere">'));
where.value = "#side";
check("changing `to` moves the children", modal()?.parentNode === side && !document.body.querySelector(":scope > .modal"));
off.value = true;
check("disabled renders them in place", modal()?.parentNode === root.querySelector(".modal-host"));
off.value = false;
check("…and back out", modal()?.parentNode === side);
show.value = false;
check("they go when their component goes", modal() == null && !document.querySelector(".badge"));
check("no other warnings", !warnings.length, take());
