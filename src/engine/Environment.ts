import { Getter } from '#!';
import { ComponentDefinition, DirectiveDefinition, EnvironmentContext, EnvironmentExtensionOptions, EnvironmentScope, NormalisedComponentData } from '#engine';
import { isValidDirective, isValidTag } from '#internal/document';
import { DIRECTIVES } from '#internal/render';
import { toKebabCase } from '#util';

export default class Environment {
  private readonly _data: NormalisedComponentData;
  private readonly _local: EnvironmentContext;
  private readonly _global: EnvironmentContext;
  private readonly _scopes: EnvironmentScope[];

  constructor(data: NormalisedComponentData, global: EnvironmentContext, local: EnvironmentContext, scopes: EnvironmentScope[] = []) {
    this._data = data;
    this._global = this._sanitizeContext(global);
    this._local = this._sanitizeContext(local);
    this._scopes = scopes;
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
    return new Environment(
      options.data
        ? (typeof options.data == 'function'
          ? options.data(this._data) : this._data) : this._data,
      this._global,
      options.local ?? this._local,
      options.data && typeof options.data != 'function' ? [...this._scopes, options.data] : undefined,
    );
  }

  getter(code: string): Getter<any> {
    let func = new Function(`with (this) return ${this._scopes.map(scope => `${scope.code} => `).join('')}() => (\n${code}\n);`).call(this._data);

    for (const scope of this._scopes)
      func = func(scope.args);

    return func;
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
