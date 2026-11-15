/*
 * A DOM for a suite (Q2): a jsdom window made from the suite's own markup and
 * options (a URL, for the router), with what Mana and Ledger reach for put on
 * globalThis, as a browser has it. Each test file runs in its own process, so
 * each gets a fresh one. jsdom has no PointerEvent; MouseEvent stands in. A
 * page with no URL has no sessionStorage (jsdom refuses it), as before.
 */
import { JSDOM } from "jsdom";

export function useDom(html = "", options = {}) {
  const { window } = new JSDOM(html, options);

  Object.assign(globalThis, {
    window,
    document: window.document,
    AbortController: window.AbortController,
    Blob: window.Blob,
    CSSStyleDeclaration: window.CSSStyleDeclaration,
    customElements: window.customElements,
    Element: window.Element,
    Event: window.Event,
    FocusEvent: window.FocusEvent,
    HTMLButtonElement: window.HTMLButtonElement,
    HTMLDialogElement: window.HTMLDialogElement,
    HTMLElement: window.HTMLElement,
    HTMLInputElement: window.HTMLInputElement,
    HTMLSelectElement: window.HTMLSelectElement,
    HTMLTextAreaElement: window.HTMLTextAreaElement,
    HTMLUnknownElement: window.HTMLUnknownElement,
    KeyboardEvent: window.KeyboardEvent,
    MouseEvent: window.MouseEvent,
    MutationObserver: window.MutationObserver,
    Node: window.Node,
    PointerEvent: window.MouseEvent,
    PopStateEvent: window.PopStateEvent,
    SVGElement: window.SVGElement
  });

  if(options.url)
    globalThis.sessionStorage = window.sessionStorage;

  return window;
}
