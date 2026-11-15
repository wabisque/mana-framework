import { check } from "@mana-js/testing/check";
import { useDom } from "@mana-js/testing/dom";

// R5: @event on elements (rewritten 2026-10-29 after the original file was overwritten).
const w = useDom('<main id="app"></main>', { url: "http://ledger.test/" });

const warnings = [], errors = []; console.warn = m => warnings.push(m); console.error = (m, e) => errors.push(`${m} ${e?.message ?? ""}`);
const { createApp } = await import("@mana-js/runtime"); const { ref } = await import("@mana-js/reactivity");

const log = [], count = ref(0), name = ref("click");
const C = {
  setup() { return { count, name, log, note: e => log.push(`note:${e.type}`), add: n => log.push(`add:${n}`) }; },
  template: `<div id="root" @click="log.push('root')">
    <button id="ref" @click="note">a</button>
    <button id="call" @click="add(2)">b</button>
    <button id="ev" @click="note($event)">c</button>
    <button id="stmt" @click="count = count + 1; log.push('stmt')">d</button>
    <button id="stop" @click.stop="log.push('stop')">e</button>
    <a id="prev" href="#x" @click.prevent>f</a>
    <div id="self" @click.self="log.push('self')"><span id="inner">g</span></div>
    <button id="once" @click.once="log.push('once')">h</button>
    <input id="key" @keyup.enter="log.push('enter')" @keyup.esc="log.push('esc')" @keydown.page-down="log.push('pgdn')">
    <button id="ctrl" @click.ctrl="log.push('ctrl')" @click.ctrl.exact="log.push('ctrl-exact')">i</button>
    <button id="right" @mouseup.right="log.push('right')">j</button>
    <button id="dyn" @[name]="log.push('dyn:' + name)">k</button>
    <form id="form" @submit.prevent="log.push('submit')"><button>s</button></form>
  </div>` };
createApp(C).mount("#app");
const $ = id => document.getElementById(id);
const click = (id, init = {}) => { const e = new w.MouseEvent("click", { bubbles: true, cancelable: true, ...init }); $(id).dispatchEvent(e); return e; };
const key = (type, k, id = "key") => $(id).dispatchEvent(new w.KeyboardEvent(type, { key: k, bubbles: true }));
const take = () => log.splice(0).join(",");
click("ref"); check("a method reference gets the event", take() == "note:click,root");
click("call"); check("a call runs with its arguments", take() == "add:2,root");
click("ev"); check("$event is the event", take() == "note:click,root");
click("stmt"); check("statements run in order and can assign", take() == "stmt,root" && count.value == 1);
click("stop"); check(".stop keeps it from bubbling", take() == "stop");
const p = click("prev"); check(".prevent with no handler prevents the default", p.defaultPrevented && take() == "root");
click("inner"); check(".self ignores events from children", take() == "root");
click("self"); check("…and runs for its own", take() == "self,root");
click("once"); click("once"); check(".once runs once", take() == "once,root,root");
key("keyup", "Enter"); key("keyup", "Escape"); key("keyup", "a"); check("key modifiers pick the key; two on one tag", take() == "enter,esc");
key("keydown", "PageDown"); check("any key in kebab-case", take() == "pgdn");
click("ctrl", { ctrlKey: true }); check(".ctrl, and .exact with only ctrl held", take() == "ctrl,ctrl-exact,root");
click("ctrl", { ctrlKey: true, shiftKey: true }); check(".exact stops with another key held", take() == "ctrl,root");
click("ctrl"); check("without ctrl neither runs", take() == "root");
$("right").dispatchEvent(new w.MouseEvent("mouseup", { button: 2, bubbles: true })); $("right").dispatchEvent(new w.MouseEvent("mouseup", { button: 0, bubbles: true }));
check(".right picks the button", take() == "right");
click("dyn"); check("@[event] listens to the named event", take() == "dyn:click,root");
name.value = "dblclick"; click("dyn"); $("dyn").dispatchEvent(new w.MouseEvent("dblclick", { bubbles: true }));
check("…and moves when the name changes", take() == "root,dyn:dblclick", log.join());
const s = new w.Event("submit", { cancelable: true, bubbles: true }); $("form").dispatchEvent(s);
check("@submit.prevent runs and prevents", s.defaultPrevented && take().startsWith("submit"));
check("no warnings or errors", !warnings.length && !errors.length, [...warnings, ...errors].join(" | "));
