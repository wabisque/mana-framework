import { ComponentDefinition, ComponentRegistry, type Document, EntityProxiedContext, proxifyEntityContext } from '#rendering';
import { toKebabCase } from '#util';
import { EnvironmentContext, EnvironmentOptions } from './types';

export default class Environment {
  readonly app: EnvironmentContext;
  readonly context: EntityProxiedContext;

  private readonly _components: ComponentRegistry;

  constructor(app: EnvironmentContext, options: EnvironmentOptions = {}) {
    this.app = app;
    this.context = options.context ?? proxifyEntityContext({});
    this._components = options.components ?? {};
  }

  resolveAttribute(document: Document, name: string, value: string): void {
    // for (const directive of this.app.directives) {
    //   if (directive.matches(name))
    //     return directive.execute(this, document, name, value);
    // }

    document.attr(name, value);
  }

  resolveComponent(name: string): ComponentDefinition | null {
    name = toKebabCase(name);

    for (const key in this._components) {
      if (name == toKebabCase(key))
        return this._components[key];
    }

    for (const key in this.app.components) {
      if (name == toKebabCase(key))
        return this.app.components[key];
    }

    return null;
  }
}
