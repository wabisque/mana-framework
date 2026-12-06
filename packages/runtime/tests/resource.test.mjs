import { check } from "@mana-js/testing/check";
import { useDom } from "@mana-js/testing/dom";

const w = useDom('<main id="app"></main>', { url: "http://ledger.test/" });

const warnings = [], errors = []; console.warn = m => warnings.push(m); console.error = (m, e) => errors.push(`${m} ${e?.message ?? ""}`);
const { createApp } = await import("@mana-js/runtime"); const { ref, resource } = await import("@mana-js/reactivity");

const wait = ms => new Promise(r => setTimeout(r, ms));
// a fake API: answers after `delay` ms; "bad" fails
const calls = [];
const api = (period, delay = 20) => { calls.push(period); return new Promise((resolve, reject) => setTimeout(() => period == "bad" ? reject(new Error("down")) : resolve({ period, income: period.length * 100 }), delay)); };
const period = ref("month"), delays = { month: 20, quarter: 60, year: 10 }, show = ref(true);
let figures;
const Page = { setup() { figures = resource(() => api(period.value, delays[period.value] ?? 20)); return { figures, period }; },
  template: `<div id="page"><p class="loading" m-if="figures.loading && !figures.data">Loading…</p><p class="error" m-else-if="figures.error">{{ figures.error.message }} <button @click="figures.reload()">Try again</button></p><p class="data" m-else>{{ figures.data.period }}: {{ figures.data.income }}<span m-if="figures.loading"> (updating)</span></p></div>` };
createApp({ components: { Page }, setup() { return { show }; }, template: `<Page m-if="show" />` }).mount("#app");
const page = () => document.getElementById("page")?.textContent.trim();
check("it starts loading at once", figures.loading && figures.data === undefined && page() == "Loading…" && calls.join() == "month");
await wait(30);
check("then shows the data", !figures.loading && figures.data?.income == 500 && page() == "month: 500", page());
period.value = "quarter";
check("a dependency changing fetches again, keeping the old data meanwhile", figures.loading && page() == "month: 500 (updating)" && calls.at(-1) == "quarter", page());
period.value = "year";
await wait(30);
check("a newer request wins", figures.data?.period == "year" && page() == "year: 400", page());
await wait(50);
check("…and the older, slower answer is ignored when it comes", figures.data?.period == "year" && page() == "year: 400", page());
period.value = "bad"; await wait(30);
check("a failure sets error", figures.error?.message == "down" && !figures.loading && page().startsWith("down"), page());
delays.bad = 20;
period.value = "month"; await wait(30);
check("the next success clears it", figures.error === null && page() == "month: 500");
const before = calls.length;
document.querySelector("#page button")?.dispatchEvent(new w.Event("click"));
figures.reload(); await wait(30);
check("reload() asks again with the same inputs", calls.length == before + 1 && calls.at(-1) == "month" && !figures.loading);
period.value = "quarter";
const resourceRef = figures;
show.value = false;
await wait(80);
check("an answer that arrives after the component has gone is ignored", resourceRef.data?.period == "month" && resourceRef.loading);
const n = calls.length; period.value = "year"; await wait(20);
check("…and it no longer fetches", calls.length == n);
const sync = resource(() => 42); await wait(0);
check("a plain value works too", sync.data == 42 && !sync.loading);
const thrown = resource(() => { throw new Error("now"); });
check("a fetcher that throws at once sets error", thrown.error?.message == "now" && !thrown.loading);
check("no warnings or errors", !warnings.length && !errors.length, [...warnings, ...errors].join(" | "));
