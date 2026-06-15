import { AttributePair, ComponentDefinition, ComponentRegistry, type Document, EntityProxiedContext } from '#rendering';
import { proxifyEntityContext, toKebabCase } from '#util';
import { EnvironmentContext, EnvironmentOptions } from './types';

export default class Environment {
  readonly app: EnvironmentContext;
  readonly context: EntityProxiedContext;

  private readonly components: ComponentRegistry;

  constructor(app: EnvironmentContext, options: EnvironmentOptions = {}) {
    this.app = app;
    this.context = options.context ?? proxifyEntityContext({});
    this.components = options.components ?? {};
  }

  resolveAttribute(document: Document, key: string, value: string): void {
    for (const directive of this.app.directives) {
      if (directive.matches(key))
        return directive.execute(this, document, key, value);
    }

    document.attr(key, () => value);
  }

  resolveComponent(name: string): ComponentDefinition | null {
    name = toKebabCase(name);

    for (const key in this.components) {
      if (name == toKebabCase(key))
        return this.components[key];
    }

    for (const key in this.app.components) {
      if (name == toKebabCase(key))
        return this.app.components[key];
    }

    return null;
  }
}
