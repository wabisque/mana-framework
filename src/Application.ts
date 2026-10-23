import type { Component } from "#!";
import ComponentEntity from "#renderer/ComponentEntity";
import type Entity from "#renderer/Entity";

// Everything that only exists while the app is mounted, kept together so one check covers all of it.
interface ApplicationMount {
  entity: Entity;
  entrails: Element[];
  target: HTMLElement;
}

export default class Application {
  private readonly component: Component;
  private mounted: ApplicationMount | null;

  constructor(rootComponent: Component) {
    this.component = rootComponent;
    this.mounted = null;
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

    const template = this.component.template ?? targetElement.innerHTML;
    const entity = new ComponentEntity(template);
    const entrails = [...targetElement.children];

    targetElement.textContent = "";

    entity.mount(targetElement);

    targetElement.removeAttribute("m-cloak");
    targetElement.setAttribute("data-m-app", "");

    this.mounted = { entity, entrails, target: targetElement };
  }

  unmount() {
    if(!this.mounted)
      return void console.warn("[mana] This app isn't mounted.");

    const { entity, entrails, target } = this.mounted;

    entity.unmount();
    target.removeAttribute("data-m-app");
    target.append(...entrails);

    this.mounted = null;
  }
}
