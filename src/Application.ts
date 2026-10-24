import type { ApplicationMount, Component } from "#!";
import { registerApp, unregisterApp } from "#internal/debug";
import { normaliseTag } from "#internal/element";
import { ComponentEntity } from "#renderer";

export default class Application {
  private readonly rootComponent: Component;
  private readonly components;
  private mounted: ApplicationMount | null;

  get isMounted() {
    return !!this.mounted;
  }

  constructor(rootComponent: Component) {
    this.rootComponent = rootComponent;
    this.components = new Map<string, Component>();
    this.mounted = null;
  }

  // Registers a component for every template in the app, after each template's local ones.
  component(name: string, definition: Component) {
    const key = normaliseTag(name);

    if(this.components.has(key))
      console.warn(`[mana] A component named "${name}" is already registered; replacing it.`);

    this.components.set(key, definition);

    return this;
  }

  mount(targetSelector: string): void;
  mount(targetElement: HTMLElement): void;
  mount(target: string | HTMLElement): void {
    if(this.mounted)
      return void console.warn("[mana] This app has already been mounted.");

    const targetElement = typeof target == "string"
      ? document.querySelector<HTMLElement>(target)
      : target;

    if(!targetElement)
      return void console.warn(`[mana] Mount target "${target}" was not found.`);

    const template = this.rootComponent.template ?? targetElement.innerHTML;
    const entity = new ComponentEntity(this.rootComponent, { globals: this.components }, { usage: { template } });
    const entrails = [...targetElement.children];

    targetElement.textContent = "";

    entity.mount(targetElement);

    targetElement.removeAttribute("m-cloak");
    targetElement.setAttribute("data-m-app", "");

    this.mounted = { entity, entrails, target: targetElement };

    registerApp(targetElement, entity);
  }

  unmount() {
    if(!this.mounted)
      return void console.warn("[mana] This app isn't mounted.");

    const { entity, entrails, target } = this.mounted;

    entity.unmount();
    unregisterApp(target);
    target.removeAttribute("data-m-app");
    target.append(...entrails);

    this.mounted = null;
  }
}
