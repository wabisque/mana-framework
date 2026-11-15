/*
 * Runs one sample from the guide (N6) in a process of its own, for guide.test.mjs: its files are in a
 * folder of their own, beside a node_modules that links @mana-js/mana to its package, so they import the
 * package as an app does. A page is loaded into jsdom, its classic scripts run there (a script whose src
 * ends in mana.global.js gets the built file), and its module scripts and the sample's entry are imported
 * here, with jsdom's window as the browser's. `.mana` files are compiled as they're imported, as Ledger's
 * suites do, and `vite` is a stand-in whose defineConfig() hands back its argument.
 *
 * Then the sample's test runs (an async function body, with the helpers below), what it logged is
 * compared with the `// logs …` notes in its code, and anything it warned or reported that the test
 * didn't claim fails it. The result goes to result.json in the sample's folder.
 */
import { compile, componentModule, filePart, partSource } from "@mana-js/mana/compiler";
import jsdom from "jsdom";
import assert from "node:assert/strict";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { join, relative } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { format } from "node:util";

const { JSDOM, requestInterceptor, VirtualConsole } = jsdom;
const spec = JSON.parse(readFileSync(process.argv[2], "utf8"));
const dist = new URL("../../dist/", import.meta.url);
const VITE = "data:text/javascript,export function defineConfig(config) { return config; }";

registerHooks({
  resolve(specifier, context, nextResolve) {
    if(specifier == "vite")
      return { url: VITE, shortCircuit: true };

    const bundle = /(mana\.(?:esm|global)(?:\.prod)?\.js)$/.exec(specifier);

    if(bundle && specifier.startsWith("."))
      return { url: new URL(bundle[1], dist).href, shortCircuit: true };

    // An import without an extension, as a bundler allows: the TypeScript or JavaScript file of that name.
    if(specifier.startsWith(".") && !/\.\w+$/.test(specifier) && context.parentURL?.startsWith("file:")) {
      for(const extension of [".ts", ".js"]) {
        const file = new URL(specifier + extension, context.parentURL);

        if(existsSync(file))
          return nextResolve(file.href, context);
      }
    }

    return nextResolve(specifier, context);
  },
  load(url, context, nextLoad) {
    const address = new URL(url);

    if(address.protocol != "file:" || !address.pathname.endsWith(".mana"))
      return nextLoad(url, context);

    const path = fileURLToPath(address);
    const compiled = compile(readFileSync(path, "utf8"), { file: relative(spec.dir, path) });
    const part = filePart(address.search.slice(1));

    if(!part)
      return { format: "module", source: componentModule(compiled), shortCircuit: true };

    return {
      format: part.type == "script" && compiled.script?.lang == "ts" ? "module-typescript" : "module",
      source: part.type == "style" ? "" : partSource(compiled, part) ?? "",
      shortCircuit: true,
    };
  },
});

const logs = [];
const warnings = [];
const errors = [];
const record = (list) => (...args) => void list.push(format(...args));

// What the console tools print around what they log (groups, tables) isn't compared.
const ignore = () => {};

Object.assign(console, {
  log: record(logs),
  info: record(logs),
  warn: record(warnings),
  error: record(errors),
  debug: ignore,
  dir: ignore,
  group: ignore,
  groupCollapsed: ignore,
  groupEnd: ignore,
  table: ignore,
});

const virtualConsole = new VirtualConsole();

virtualConsole.on("log", record(logs));
virtualConsole.on("info", record(logs));
virtualConsole.on("warn", record(warnings));
virtualConsole.on("error", record(errors));
virtualConsole.on("jsdomError", (error) => void errors.push(String(error.stack ?? error)));

// The page's scripts: the built files from dist/, and nothing from the network.
const resources = {
  interceptors: [
    requestInterceptor((request) => {
      const bundle = /(mana\.global(?:\.prod)?\.js)$/.exec(request.url);

      return bundle
        ? new Response(readFileSync(new URL(bundle[1], dist)), { headers: { "Content-Type": "text/javascript" } })
        : new Response("", { status: 404 });
    }),
  ],
};

const markup = spec.page ?? "<!doctype html><html><body><div id=\"app\"></div></body></html>";
const { window } = new JSDOM(markup, {
  url: "http://localhost/",
  runScripts: spec.page ? "dangerously" : undefined,
  resources: spec.page ? resources : undefined,
  pretendToBeVisual: true,
  virtualConsole,
});

for(const name of [
  "AbortController", "Blob", "CSSStyleDeclaration", "CustomEvent", "customElements", "Element", "Event", "FocusEvent",
  "HTMLButtonElement", "HTMLDialogElement", "HTMLElement", "HTMLInputElement", "HTMLSelectElement",
  "HTMLTextAreaElement", "HTMLUnknownElement", "KeyboardEvent", "MouseEvent", "MutationObserver", "Node",
  "PopStateEvent", "SVGElement", "localStorage", "sessionStorage", "history", "location",
]) {
  globalThis[name] = window[name];
}

Object.assign(globalThis, { window, document: window.document, PointerEvent: window.MouseEvent });

const settle = async (turns = 5) => {
  for(let turn = 0; turn < turns; turn++)
    await new Promise((resolve) => setTimeout(resolve, 0));
};

const element = (selector) => {
  const found = window.document.querySelector(selector);

  assert.ok(found, `Nothing matches ${selector}`);

  return found;
};

const helpers = {
  assert,
  document: window.document,
  window,
  logs,
  settle,
  html: (selector = "#app") => element(selector).innerHTML,
  text: (selector = "#app") => element(selector).textContent.replace(/\s+/g, " ").trim(),
  click: async (selector) => {
    element(selector).dispatchEvent(new window.MouseEvent("click", { bubbles: true, cancelable: true, button: 0 }));
    await settle();
  },
  input: async (selector, value) => {
    const field = element(selector);

    field.value = value;
    field.dispatchEvent(new window.Event("input", { bubbles: true }));
    await settle();
  },
  key: async (selector, key) => {
    element(selector).dispatchEvent(new window.KeyboardEvent("keydown", { key, bubbles: true }));
    await settle();
  },
  // Imports one of the sample's files.
  load: (name) => import(pathToFileURL(join(spec.dir, name)).href),
  // Claims the first warning matching `pattern`, so the sample may give it.
  warned: (pattern) => {
    const index = warnings.findIndex((warning) => pattern.test(warning));

    assert.notEqual(index, -1, `Expected a warning matching ${pattern}; got ${JSON.stringify(warnings)}`);
    warnings.splice(index, 1);
  },
};

let failure = null;

try {
  if(spec.page) {
    if(window.document.readyState != "complete")
      await new Promise((resolve) => window.addEventListener("load", resolve));

    let index = 0;

    for(const script of window.document.querySelectorAll("script[type=module]")) {
      const file = join(spec.dir, `page-module-${index++}.mjs`);

      writeFileSync(file, script.textContent);
      await import(pathToFileURL(file).href);
    }
  }

  // A component is mounted on #app, as an app's entry would.
  if(spec.entry?.endsWith(".mana")) {
    const mount = join(spec.dir, "mount-entry.mjs");

    writeFileSync(mount, `import { createApp } from "@mana-js/mana";\nimport Root from "./${spec.entry}";\n\ncreateApp(Root).mount("#app");\n`);
    await import(pathToFileURL(mount).href);
  } else if(spec.entry) {
    await import(pathToFileURL(join(spec.dir, spec.entry)).href);
  }

  await settle();

  if(spec.test) {
    const AsyncFunction = (async () => {}).constructor;

    await new AsyncFunction(...Object.keys(helpers), spec.test)(...Object.values(helpers));
  }

  if(spec.logs.length)
    assert.deepEqual(logs, spec.logs, "What it logged");

  assert.deepEqual(warnings, [], "Warnings nobody expected");
  assert.deepEqual(errors, [], "Errors");
} catch(error) {
  failure = String(error?.stack ?? error);
}

writeFileSync(join(spec.dir, "result.json"), JSON.stringify({ failure }));
process.exit(0);
