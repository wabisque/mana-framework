import { Scope } from "@mana-js/reactivity";
import { within } from "@mana-js/reactivity/internal/tracking";
import type { Component } from "#core";
import { createComponentRegistry } from "#internal/component";
import ComponentEntity from "#renderer/ComponentEntity";
import ServerComment from "#server/ServerComment";
import ServerElement from "#server/ServerElement";
import ServerFragment from "#server/ServerFragment";
import ServerNode from "#server/ServerNode";
import ServerText from "#server/ServerText";

export interface RenderToStringOptions {
  // What the component's props are given.
  props?: Readonly<Record<string, unknown>>;
  // Components every template may use, by name, as `app.component()` registers them.
  components?: Readonly<Record<string, Component>>;
}

// A test for `instanceof` against a server element: `instanceof HTMLInputElement` in the entities means an `<input>`.
const element = (tag?: string) => ({
  [Symbol.hasInstance]: (value: unknown) => value instanceof ServerElement && (tag === undefined || value.tagName == tag),
});

const document = {
  createComment: (data: string) => new ServerComment(data),
  createDocumentFragment: () => new ServerFragment(),
  createElement: (tag: string) => new ServerElement(tag),
  createElementNS: (_namespace: string, tag: string) => new ServerElement(tag),
  createRange: () => { throw new Error("[mana] A server render never changes a list."); },
  createTextNode: (data: string) => new ServerText(data),
  querySelector: () => null,
};

// What the entities reach for as globals while a server render runs: this document and the element classes they test against. A browser's, where there is one (a test's jsdom), is put back after.
function provided() {
  return {
    document,
    Element: element(),
    HTMLDialogElement: element("dialog"),
    HTMLElement: element(),
    HTMLInputElement: element("input"),
    HTMLSelectElement: element("select"),
    HTMLTextAreaElement: element("textarea"),
    MutationObserver: class { observe() {} disconnect() {} },
    Node: ServerNode,
  };
}

// Renders a component to HTML text (M14), for a page or a mail that's made on a server, where there's no browser: the same entities that build a page in one, into a tree of nodes that's written out instead of
// shown. What the browser has that the server doesn't it leaves: nothing is mounted (no `onMounted()`, no listeners, no `<Teleport>`), and a ref's value is what it's worth when the render ends. The reactivity is
// the browser's, run once, then stopped. The props are what a view is given: those the component declares are its props, and the rest aren't passed to a root that isn't there to take them.
export function renderToString(component: Component, options: RenderToStringOptions = {}): string {
  const saved = Object.fromEntries(Object.keys(provided()).map(name => [name, Reflect.get(globalThis, name)]));
  const scope = within(null, () => new Scope());

  Object.assign(globalThis, provided());

  try {
    const wrapper: Component = {
      components: { Root: { ...component, inheritAttrs: false } },
      setup: () => ({ given: options.props ?? {} }),
      template: `<Root m-bind="given" />`,
    };
    const entity = scope.run(() => new ComponentEntity(wrapper, { globals: createComponentRegistry(options.components) }, { usage: { template: wrapper.template ?? "" } }));
    const page = new ServerFragment();

    entity.mount(page as never);

    return page.toHTML();
  } finally {
    scope.dispose();

    for(const [name, value] of Object.entries(saved)) {
      if(value === undefined)
        Reflect.deleteProperty(globalThis, name);
      else
        Reflect.set(globalThis, name, value);
    }
  }
}
