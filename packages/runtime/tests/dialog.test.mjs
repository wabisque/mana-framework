import { check } from "@mana-js/testing/check";
import { useDom } from "@mana-js/testing/dom";

const w = useDom('<main id="app"></main>', { url: "http://ledger.test/" });

// A stand-in for the browser's modal dialog, which jsdom lacks: showModal() opens (and refuses a dialog
// that isn't in the page, as browsers do), close() closes and fires "close" a task later, Escape fires a
// cancelable "cancel" and closes unless it's prevented.
const P = w.HTMLDialogElement.prototype; let modals = 0;
P.showModal = function() { if(!this.isConnected) throw new Error("InvalidStateError: not connected"); modals++; this.setAttribute("open", ""); };
P.close = function() { if(!this.open) return; this.removeAttribute("open"); setTimeout(() => this.dispatchEvent(new w.Event("close"))); };
Object.defineProperty(P, "open", { get() { return this.hasAttribute("open"); }, configurable: true });
const escape = d => { const e = new w.Event("cancel", { cancelable: true }); d.dispatchEvent(e); if(!e.defaultPrevented) d.close(); };
const warnings = [], errors = []; console.warn = m => warnings.push(m); console.error = (m, e) => errors.push(`${m}${e?.message ? " " + e.message : ""}`);
const { createApp } = await import("@mana-js/runtime"); const { ref } = await import("@mana-js/reactivity");

const take = () => [...warnings.splice(0), ...errors.splice(0)].join(" | ");
const tick = () => new Promise(r => setTimeout(r, 5));

const editing = ref(true), confirming = ref(false), closedBy = ref("any"), name = ref("Cash");
createApp({ setup: () => ({ editing, confirming, closedBy, name }), template: `
  <button class="open" @click="editing = true">New account</button>
  <dialog class="edit" m-model="editing" :closedby="closedBy"><input class="name" m-model="name"><button class="cancel" @click="editing = false">Cancel</button></dialog>
  <dialog class="confirm" m-model="confirming" closedby="none"><form method="dialog"><button class="ok">OK</button></form></dialog>` }).mount("#app");
const $ = s => document.querySelector(s);
check("a dialog whose model starts true opens as a modal once it's in the page (not while its template is built)", !$(".edit").open && modals == 0);
await Promise.resolve();
check("…by the next microtask", $(".edit").open && modals == 1);
$(".cancel").dispatchEvent(new w.MouseEvent("click", { bubbles: true })); await tick();
check("setting the model false closes it", !$(".edit").open && editing.value === false);
editing.value = true;
check("setting it true opens it again, at once now it's in the page", $(".edit").open && modals == 2);
const name0 = $(".name"); name0.value = "Bank"; name0.dispatchEvent(new w.Event("input", { bubbles: true })); name0.dispatchEvent(new w.Event("change", { bubbles: true }));
check("its inputs' events bubbling up don't touch the dialog's model", editing.value === true && $(".edit").open && name.value == "Bank");
escape($(".edit")); await tick();
check("the browser closing it (Escape) sets the model false", editing.value === false && !$(".edit").open);

// closedby, filled in (jsdom, like Safari, has no closedBy)
editing.value = true;
const click = (target, x) => target.dispatchEvent(new w.MouseEvent("click", { bubbles: true, clientX: x, clientY: x }));
$(".edit").getBoundingClientRect = () => ({ left: 100, right: 400, top: 100, bottom: 400 });
click($(".name"), 200); await tick();
check("closedby=any: a click inside doesn't close it", $(".edit").open);
click($(".edit"), 200); await tick();
check("…nor a click on the dialog's own padding, inside its box", $(".edit").open);
click($(".edit"), 20); await tick();
check("…a click on the backdrop (outside its box) does, and the model follows", !$(".edit").open && editing.value === false);
editing.value = true; closedBy.value = "closerequest";
click($(".edit"), 20); await tick();
check("bound :closedby=closerequest: the backdrop no longer closes it", $(".edit").open);
escape($(".edit")); await tick();
check("…Escape still does", !$(".edit").open && editing.value === false);
confirming.value = true;
escape($(".confirm")); await tick();
check("closedby=none: Escape doesn't close it; it must be answered", $(".confirm").open && confirming.value === true);
$(".confirm").close(); await tick();
check("…closing it otherwise (a form with method=dialog, say) sets the model false", confirming.value === false);
check("no warnings or errors", !take(), take());

// m-model's hosts
const bad = document.createElement("main"); bad.id = "bad"; document.body.append(bad);
let thrown = "";
try { createApp({ setup: () => ({ x: ref(true) }), template: `<section m-model="x"></section>` }).mount("#bad"); } catch(e) { thrown = e.message; }
check("m-model still isn't allowed on other elements", /m-model/.test(thrown + take()), thrown);
