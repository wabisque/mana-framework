import { Getter } from '#!';
import {
  ComponentDefinition,
  EntityDataMap,
  ComponentRegistry,
  EnvironmentGlobals,
  EnvironmentOptions,
  stringIsValidComponentName,
} from '#core';
import { generateEntityContext } from '#internal/core';
import { stringToKebabCase } from '#util';

export default class Environment {
  readonly context: EntityDataMap;
  readonly globals: EnvironmentGlobals;

  private readonly _components: ComponentRegistry;

  constructor(globals: EnvironmentGlobals, options: EnvironmentOptions) {
    this.globals = globals;
    this.context = generateEntityContext(options.context);
    this._components = {};

    for (const key in options.components) {
      if (!stringIsValidComponentName(key))
        continue;

      const name = stringToKebabCase(key);

      if (!Object.hasOwn(this._components, name))
        this._components[name] = options.components[key];
    }
  }

  getter(code: string): Getter<any> {
    return new Function(`with (this) return (\n${code}\n);`).bind(this.context);
  }

  component(name: string): ComponentDefinition | null {
    if (!stringIsValidComponentName(name))
      throw new Error('Invalid component name.');

    name = stringToKebabCase(name);

    for (const key in this._components) {
      if (name == key)
        return this._components[key];
    }

    for (const key in this.globals.components) {
      if (name == key)
        return this.globals.components[key];
    }

    return null;
  }
}
