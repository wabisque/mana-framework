import { ComponentDefinition, ComponentRegistry } from '#engine';
import Component from '#engine/Component';
import { isValidTagName } from '#internal/dom';
import { toKebabCase } from '#util';

export default class Application {
  private readonly _components: ComponentRegistry;
  private readonly _root: ComponentDefinition;

  constructor(root: ComponentDefinition) {
    this._root = root;
    this._components = {};
  }

  component(name: string, definition: ComponentDefinition): this {
    if (!isValidTagName(name))
      throw new Error(`Invalid component name: '${name}'`);

    this._components[name = toKebabCase(name)] = definition;

    return this;
  }

  mount(target: string | Element): void {
    if (typeof target == 'string') {
      const element = document.querySelector(target);

      if (!element)
        throw new Error(`Target element not found: '${target}'`);

      target = element;
    }

    const definition: ComponentDefinition = {
      ...this._root,
      template: this._root.template ?? target.innerHTML,
    };

    // TODO: Implement a proper mounting mechanism for the root component
  }
}
