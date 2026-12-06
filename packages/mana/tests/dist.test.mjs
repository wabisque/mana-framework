// The files for using Mana without a bundler (N3), as `npm run build` leaves them in dist/: an ES module and
// a script putting `Mana` on `window`, in development and production (N4), each with exactly what the
// package itself exports.
import { existsSync, readFileSync } from "node:fs";
import { check } from "@mana-js/testing/check";
import { useDom } from "@mana-js/testing/dom";

const w = useDom('<main id="app"></main>', { url: "http://ledger.test/" });
const file = name => new URL(`../dist/${name}`, import.meta.url);
const text = name => readFileSync(file(name), "utf8");
const FILES = ["mana.esm.js", "mana.esm.prod.js", "mana.global.js", "mana.global.prod.js"];

check("the four files, without source maps (the package doesn't ship them, N1)", FILES.every(name => existsSync(file(name)) && !existsSync(file(`${name}.map`)) && !text(name).includes("sourceMappingURL")));
check("development: Mana's warnings and its console tools", ["mana.esm.js", "mana.global.js"].every(name => text(name).includes("console.warn") && text(name).includes("__MANA__")));
check("production: neither, and minified", ["mana.esm.prod.js", "mana.global.prod.js"].every(name => !text(name).includes("console.warn") && !text(name).includes("__MANA__") && text(name).split("\n").length < 5));
check("nothing for Node in them", FILES.every(name => !/["']node:|\bprocess\./.test(text(name))));

const own = Object.keys(await import("@mana-js/mana")).sort().join();
const esm = Object.keys(await import(file("mana.esm.prod.js").href)).sort().join();
check("the ES module exports what the package does", esm == own, `${esm.split(",").length} against ${own.split(",").length}`);

// As a plain <script> runs it: an indirect eval at the top level, where the suite's DOM globals are.
for(const name of ["mana.global.js", "mana.global.prod.js"]) {
  (0, eval)(text(name));
  check(`${name} puts the same on window.Mana`, Object.keys(globalThis.Mana ?? {}).sort().join() == own);
}

const { createApp, ref } = globalThis.Mana;
w.document.getElementById("app").innerHTML = "<p>{{ count }}</p>";
const count = ref(1);
createApp({ setup() { return { count }; } }).mount("#app");
count.value = 2;
check("…and an app made with it runs", w.document.querySelector("#app p")?.textContent == "2");
check("@mana-js/mana/dist/… reaches them through the package's exports", import.meta.resolve("@mana-js/mana/dist/mana.global.js").endsWith("/dist/mana.global.js"));
