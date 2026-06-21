import { Getter } from '#!';
import {
  ComponentDefinition,
  ComponentProxifiedContext,
  ComponentRegistry,
  EnvironmentGlobals,
  EnvironmentOptions,
} from '#core';
import { proxifyComponentContext } from '#core/helpers';
import { stringToKebabCase } from '#util';

export default class Environment {
  readonly context: ComponentProxifiedContext<any>;
  readonly globals: EnvironmentGlobals;

  private readonly _components: ComponentRegistry;

  constructor(globals: EnvironmentGlobals, options: EnvironmentOptions) {
    this.globals = globals;
    this.context = proxifyComponentContext(options.context);
    this._components = options.components ?? {};
  }

  resolveGetter(code: string): Getter<any> {
    return new Function(`with (this) return (\n${code}\n);`).bind(this.context);
  }

  resolveComponent(name: string): ComponentDefinition | null {
    if (!/^(?:(?:[A-Z][A-Za-z\d]*)+|[a-z][a-z\d]*(?:-[a-z][a-z\d]*)*)/.test(name))
      throw new Error('Invalid component name.');

    name = stringToKebabCase(name);

    for (const key in this._components) {
      if (name == stringToKebabCase(key))
        return this._components[key];
    }

    for (const key in this.globals.components) {
      if (name == stringToKebabCase(key))
        return this.globals.components[key];
    }

    return null;
  }
}
