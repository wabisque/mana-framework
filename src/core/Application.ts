import { ComponentDefinition, ComponentRegistry, EntityOptions, stringIsValidComponentName } from '#core';
import Component from '#core/Component';
import Environment from '#core/Environment';
import { stringToKebabCase } from '#util';

export default class Application {
  private readonly _components: ComponentRegistry;
  private readonly _definition: ComponentDefinition;
  private _root?: Component;

  constructor(component: ComponentDefinition) {
    this._definition = component;

    this._components = {};
  }

  component(name: string, component: ComponentDefinition): this {
    if (!stringIsValidComponentName(name))
      throw new Error('Invalid component name.');

    name = stringToKebabCase(name);

    if (Object.hasOwn(this._components, name))
      throw new Error('Component already registered.');

    this._components[name] = component;

    return this;
  }

  mount(target: string | Element): void {
    if (this._root)
      return;

    if (typeof target == 'string') {
      const el = document.querySelector(target);

      if (!el)
        throw new Error('Target element not found.');

      target = el;
    }

    const definition: ComponentDefinition = {
      ...this._definition,
      template: this._definition.template ?? target.innerHTML,
    };
    const options: EntityOptions = {
      environment: new Environment(
        { components: this._components },
        { context: {} },
      ),
      target,
    };

    target.replaceChildren();

    this._root = new Component(definition, options);
    this._root.mount();

    console.log(this._root);
  }
}
