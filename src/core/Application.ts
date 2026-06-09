import { Component, type ComponentDefinition } from '#rendering';

export default class Application {
  private readonly options: ComponentDefinition;
  private root?: Component;

  constructor(options: ComponentDefinition) {
    this.options = options;
  }

  mount(target: string): void {
    if (this.root)
      return;

    const targetEl = document.querySelector(target);

    if (!targetEl)
      throw new Error('Target element not found.');

    this.root = new Component({
      ...this.options,
      template: this.options.template || targetEl.innerHTML,
    });

    targetEl.replaceChildren();

    this.root.mount(targetEl);
  }
}
