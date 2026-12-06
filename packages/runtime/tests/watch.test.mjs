import { check } from "@mana-js/testing/check";
import { useDom } from "@mana-js/testing/dom";

const w = useDom('<main id="app"></main>');

const warnings = [], errors = []; console.warn = m => warnings.push(m); console.error = (m, e) => errors.push(`${m} ${e?.message ?? ""}`);
const { Scope, batch, computed, reactive, ref, watch } = await import("@mana-js/reactivity"); const { createApp } = await import("@mana-js/runtime");

const json = v => JSON.stringify(v);

// A getter
const state = reactive({ path: "/", other: 0 });
const calls = [];
watch(() => state.path, (value, old) => calls.push([value, old]));
check("not called at the start (without immediate)", calls.length == 0);
state.path = "/accounts";
check("called when the source changes, with the new value and the old", json(calls) == json([["/accounts", "/"]]));
state.other++;
check("what the getter doesn't read doesn't call it", calls.length == 1);
state.path = "/accounts";
check("a write of the same value doesn't call it", calls.length == 1);

// The callback is untracked
const extra = ref(0), untracked = [];
watch(() => state.path, value => untracked.push(value + extra.value));
extra.value = 5;
check("what the callback reads isn't tracked", untracked.length == 0);
state.path = "/x";
check("…though it reads it when called", json(untracked) == json(["/x5"]));

// A ref, a computed value, a list
const period = ref("month"), id = ref(1), doubled = computed(() => id.value * 2);
const seen = [];
watch(period, (value, old) => seen.push(`ref ${old}→${value}`));
watch(doubled, (value, old) => seen.push(`computed ${old}→${value}`));
watch([period, () => id.value], ([p, i], [lastP, lastI]) => seen.push(`list ${lastP},${lastI}→${p},${i}`));
period.value = "year";
id.value = 2;
check("a ref, a computed value and a list of sources", json(seen) == json(["ref month→year", "list month,1→year,1", "computed 2→4", "list year,1→year,2"]), json(seen));
seen.length = 0;
batch(() => { period.value = "quarter"; id.value = 3; });
check("a list is called once for changes in the same batch", seen.filter(s => s.startsWith("list")).length == 1 && seen.includes("list year,2→quarter,3"), json(seen));
seen.length = 0;
batch(() => { period.value = "month"; period.value = "quarter"; });
check("…and not at all when the values end up as they were", seen.length == 0, json(seen));

// immediate
const immediateCalls = [];
watch(() => state.path, (value, old) => immediateCalls.push([value, old === undefined ? "none" : old]), { immediate: true });
check("immediate: called at once, with no old value", json(immediateCalls) == json([["/x", "none"]]));

// deep
const form = reactive({ name: "Cash", lines: [{ amount: 1 }] });
let shallow = 0, deep = 0;
watch(() => form, () => shallow++);
watch(() => form, value => { deep++; check.lastDeep = value; }, { deep: true });
form.lines[0].amount = 2;
check("without deep, a change inside the value doesn't call it", shallow == 0);
check("deep: a change anywhere inside does", deep == 1 && check.lastDeep === form);
form.lines.push({ amount: 3 });
check("…including a new item", deep == 2);

// once
const onceCalls = [];
watch(() => state.path, value => onceCalls.push(value), { once: true });
state.path = "/a"; state.path = "/b";
check("once: called for the first change only", json(onceCalls) == json(["/a"]));
const onceImmediate = [];
watch(() => state.path, value => onceImmediate.push(value), { once: true, immediate: true });
state.path = "/c";
check("once with immediate: only the immediate call", json(onceImmediate) == json(["/b"]));

// stop and onCleanup
const stopCalls = [], cleaned = [];
const stop = watch(() => state.path, (value, old, onCleanup) => { stopCalls.push(value); onCleanup(() => cleaned.push(value)); });
state.path = "/d";
check("onCleanup isn't run until the callback runs again", cleaned.length == 0);
state.path = "/e";
check("…then the last one runs first", json(cleaned) == json(["/d"]) && json(stopCalls) == json(["/d", "/e"]));
stop();
check("stop(): the last cleanup runs", json(cleaned) == json(["/d", "/e"]));
state.path = "/f";
check("…and it's no longer called", json(stopCalls) == json(["/d", "/e"]));
stop();
check("stopping twice is harmless", cleaned.length == 2);

// a scope: stops with it, cleanup included
const scope = new Scope(), scopeCalls = [], scopeCleaned = [];
scope.run(() => watch(() => state.path, (value, old, onCleanup) => { scopeCalls.push(value); onCleanup(() => scopeCleaned.push(value)); }));
state.path = "/g";
scope.dispose();
state.path = "/h";
check("in a scope: it stops when the scope is disposed, running its cleanup", json(scopeCalls) == json(["/g"]) && json(scopeCleaned) == json(["/g"]));
const scope2 = new Scope();
const stop2 = scope2.run(() => watch(() => state.path, () => {}, {}));
stop2();
check("stopped early, it leaves its scope (nothing left to dispose)", (() => { try { scope2.dispose(); return true; } catch { return false; } })());

// stale answers, as VerifyEmail does
const token = ref("a"), status = [];
let resolveA;
watch(token, (value, old, onCleanup) => {
  let current = true;
  onCleanup(() => current = false);
  new Promise(r => value == "a" ? resolveA = r : r()).then(() => current && status.push(value));
}, { immediate: true });
token.value = "b";
await new Promise(r => setTimeout(r, 5));
resolveA();
await new Promise(r => setTimeout(r, 5));
check("onCleanup lets a callback ignore an answer for a value that's changed", json(status) == json(["b"]), json(status));

// in a component: stops on unmount
const show = ref(true), path = ref("/"), childCalls = [], childCleaned = [];
const Child = { setup() { watch(path, (value, old, onCleanup) => { childCalls.push(value); onCleanup(() => childCleaned.push(value)); }); return {}; }, template: "<p>child</p>" };
createApp({ components: { Child }, setup: () => ({ show }), template: `<Child m-if="show" />` }).mount("#app");
path.value = "/one";
show.value = false;
path.value = "/two";
check("in a component: it stops when the component goes, running its cleanup", json(childCalls) == json(["/one"]) && json(childCleaned) == json(["/one"]));

// a callback that writes what another watch reads
const a = ref(1), b = ref(0);
watch(a, value => b.value = value * 10);
const bs = []; watch(b, value => bs.push(value));
a.value = 2;
check("a callback's writes reach other watches in the same flush", json(bs) == json([20]));

check("no warnings or errors", !warnings.length && !errors.length, [...warnings, ...errors].join(" | "));
