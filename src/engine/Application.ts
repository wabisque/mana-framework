import { ComponentDefinition, ComponentRegistry, Environment } from '#engine';
import Component from '#engine/Component';
import { normaliseComponentData } from '#internal/document';
import { isValidTag } from '#internal/document';
import { toKebabCase } from '#util';

export default class Application {
  private readonly _components: ComponentRegistry;
  private _instance?: Component;
  private readonly _root: ComponentDefinition;

  constructor(root: ComponentDefinition) {
    this._root = root;
    this._components = {};
  }

  component(name: string, definition: ComponentDefinition): this {
    if (!isValidTag(name))
      throw new Error(`Invalid component name: '${name}'`);

    this._components[name = toKebabCase(name)] = definition;

    return this;
  }

  mount(target: string | Element): void {
    if (this._instance)
      throw new Error('Already mounted!');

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

    this._instance = new Component(definition, {
      children: [],
      environment: new Environment(
        normaliseComponentData({}),
        {
          components: this._components,
          directives: {},
        },
        {
          components: {},
          directives: {},
        },
      ),
      parameters: [],
      target,
    });

    target.replaceChildren();

    this._instance.mount();
  }
}
