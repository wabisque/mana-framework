import { ComponentOptions } from '#!';
import { Component } from '#rendering';
import { toKebabCase } from '#util';

export default class Application<TContext extends Object = any> {
  private done: boolean;
  private readonly registry: Record<string, ComponentOptions>;
  private readonly root: Component<TContext>;

  constructor(options: ComponentOptions<TContext>) {
    this.root = new Component(options);

    this.registry = {};
    this.done = false;
  }

  component<TContext extends Object = any>(name: string, options: ComponentOptions<TContext>): this {
    this.registry[toKebabCase(name)] = options;

    return this;
  }

  mount(selector: string): void {
    if (!this.done) {
      const parent = document.querySelector(selector);

      if (!parent)
        throw new Error(`No element found for selector: ${selector}`);

      this.root.mount(parent, { registry: this.registry });

      this.done = true;
    }
  }
}
