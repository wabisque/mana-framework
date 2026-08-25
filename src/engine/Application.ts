import ParentEnvironment from '#engine/ParentEnvironment';
import {
  Component,
  type ComponentDefinition,
  type ComponentRegistry,
} from '#entity';
import { isValidTag } from '#internal/document';
import { stringIsCamelCase, stringIsPascalCase, stringToKebabCase } from '#util';

export default class Application {
  private readonly _componentRegistry: ComponentRegistry;
  private _isMounted: boolean;
  private _root?: Component;
  private _rootDefinition: ComponentDefinition;

  get isMounted(): boolean {
    return this._isMounted;
  }

  constructor(rootDefinition: ComponentDefinition) {
    this._rootDefinition = rootDefinition;
    this._componentRegistry = {};
    this._isMounted = false;
  }

  component(name: string, definition: ComponentDefinition): this {
    if (this.isMounted)
      throw new Error('Cannot assign components to already mounted application.');

    if (!isValidTag(name))
      throw new Error(`Invalid component name: '${name}'`);

    name = stringIsCamelCase(name) || stringIsPascalCase(name)
      ? stringToKebabCase(name)
      : name.toLowerCase();
    this._componentRegistry[name] = definition;

    return this;
  }

  mount(target: string | Element): void {
    if (this.isMounted)
      throw new Error('Cannot mount already mounted application!');

    if (typeof target == 'string') {
      const element = document.querySelector(target);

      if (!element)
        throw new Error(`Target element not found: '${target}'`);

      target = element;
    }

    this._rootDefinition = {
      ...this._rootDefinition,
      template: this._rootDefinition.template ?? target.innerHTML,
    };
    this._root = new Component(this._rootDefinition, {
      environment: new ParentEnvironment({ components: this._componentRegistry }),
      parseParameters: [],
      target,
    });

    target.replaceChildren();
    this._root.mount();
    this._root.activate();

    console.log(this._root);
  }
}
