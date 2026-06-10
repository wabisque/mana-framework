import { Component, type ComponentDefinition } from '#rendering';
import { isValidPropName, toKebabCase } from '#util';

export default class Application {
  private readonly options: ComponentDefinition;
  private readonly registry: Record<string, ComponentDefinition>;
  private root?: Component;

  constructor(options: ComponentDefinition) {
    this.options = options;

    this.registry = {};
  }

  component(name: string, definition: ComponentDefinition): this {
    name = toKebabCase(name);

    if (!isValidPropName(name))
      throw new Error('Invalid component name.');

    this.registry[name] = definition;

    return this;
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
