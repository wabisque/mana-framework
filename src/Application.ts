import { type Component, ComponentEntity, type Entity } from "#!";

export default class Application {
  private readonly component;
  private entity?: Entity;
  private entrails?: Element[];
  private target?: HTMLElement;

  constructor(rootComponent: Component) {
    this.component = rootComponent;
  }

  mount(targetSelector: string): void;
  mount(targetElement: HTMLElement): void;
  mount(target: string | HTMLElement): void {
    if (this.entity)
      return void console.warn("[mana] This app has already been mounted.");

    const targetElement = typeof target == "string"
      ? document.querySelector<HTMLElement>(target)
      : target;

    if (!targetElement)
      return void console.warn(`[mana] Mount target "${target}" was not found.`);

    const template = this.component.template ?? targetElement.innerHTML;

    this.entity = new ComponentEntity(template);
    this.entrails = [...targetElement.children];

    targetElement.textContent = "";

    this.entity.mount(targetElement);

    targetElement.removeAttribute("m-cloak");
    targetElement.setAttribute("data-m-app", "");

    this.target = targetElement;
  }

  unmount() {
    if (!this.entity || !this.entrails || !this.target)
      return void console.warn("[mana] This app isn't mounted.");

    this.entity.unmount();
    this.target.removeAttribute("data-m-app");
    this.target.append(...this.entrails);

    this.entity = this.entrails = this.target = undefined;
  }
}
