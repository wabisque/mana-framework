import { Getter } from '#!';
import { ComponentDefinition, DirectiveDefinition, EnvironmentContext, EnvironmentExtensionOptions, NormalisedComponentData } from '#engine';
import { isValidDirective, isValidTag } from '#internal/document';
import { DIRECTIVES } from '#internal/render';
import { toKebabCase } from '#util';

export default class Environment {
  private readonly _data: NormalisedComponentData;
  private readonly _local: EnvironmentContext;
  private readonly _global: EnvironmentContext;

  constructor(data: NormalisedComponentData, global: EnvironmentContext, local: EnvironmentContext) {
    this._data = data;
    this._global = this._sanitizeContext(global);
    this._local = this._sanitizeContext(local);
  }

  component(name: string): ComponentDefinition | null {
    if (!isValidTag(name))
      throw new Error(`Invalid component name: '${name}'`);

    name = toKebabCase(name);

    return Object.hasOwn(this._local.components, name) ? this._local.components[name]
      : (Object.hasOwn(this._global.components, name) ? this._global.components[name] : null);
  }

  directive(name: string): DirectiveDefinition | null {
    if (!isValidDirective(name))
      throw new Error(`Invalid directive name: '${name}'`);

    if (Object.hasOwn(DIRECTIVES, name))
      return null;

    return Object.hasOwn(this._local.directives, name) ? this._local.directives[name]
      : (Object.hasOwn(this._global.directives, name) ? this._global.directives[name] : null);
  }

  extend(options: EnvironmentExtensionOptions): Environment {
    const data = options.data
      ? (typeof options.data == 'function'
        ? options.data(this._data)
        : options.data)
      : this._data;
    const local = options.local ?? this._local;

    return new Environment(
      options.data
        ? (typeof options.data == 'function'
          ? options.data(this._data)
          : options.data)
        : this._data,
      this._global,
      options.local ?? this._local,
    );
  }

  getter(code: string): Getter<any> {
    return new Function(`with (this) return (\n${code}\n);`).bind(this._data);
  }

  private _sanitizeContext(context: EnvironmentContext): EnvironmentContext {
    const result = {
      components: {},
      directives: {},
    } as EnvironmentContext;

    for (const name in context.components) {
      if (!isValidTag(name))
        throw new Error(`Invalid component name: '${name}'`);

      result.components[toKebabCase(name)] = context.components[name];
    }

    for (const name in context.directives) {
      if (!isValidDirective(name))
        throw new Error(`Invalid directive name: '${name}'`);

      result.directives[name] = context.directives[name];
    }

    return result;
  }
}
