import { Component, type ComponentRegistry, type EntityOptions, type ComponentDefinition } from '#rendering';
import { proxifyEntityContext } from '#util';

export default class Application {
  private readonly definition: ComponentDefinition;
  private readonly registry: ComponentRegistry;
  private root?: Component;

  constructor(options: ComponentDefinition) {
    this.definition = options;

    this.registry = {};
  }

  component(name: string, definition: ComponentDefinition): this {
    this.registry[name] = definition;

    return this;
  }

  mount(target: string): void {
    if (this.root)
      return;

    const targetEl = document.querySelector(target);

    if (!targetEl)
      throw new Error('Target element not found.');

    const definition = {
      ...this.definition,
      template: this.definition.template || targetEl.innerHTML,
    };
    const options = {
      attributes: {},
      context: proxifyEntityContext({}),
      registry: this.registry
    } satisfies EntityOptions;

    this.root = new Component(definition, options);

    console.log(this.root);

    targetEl.replaceChildren();

    this.root.mount(targetEl);
  }
}
