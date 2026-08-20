import type { Getter, Setter } from '#!';
import type {
  ComponentData,
  ComponentDefinition,
  DirectiveDefinition,
  EnvironmentContext,
  EnvironmentDataBuilder,
  EnvironmentScope,
  NormalisedComponentData,
  ParentEnvironmentOptions,
} from '#engine';
import ChildEnvironment from '#engine/ChildEnvironment';
import Environment from '#engine/Environment';
import { generateRandomIdentifier } from '#internal/code';
import { isValidDirective, isValidTag, normaliseComponentData } from '#internal/document';
import { DIRECTIVES } from '#internal/render';
import { stringToKebabCase } from '#util';

export default class ParentEnvironment extends Environment {
  private readonly _dataBuilder: EnvironmentDataBuilder<any> | null;
  private _data!: NormalisedComponentData<any>;
  private readonly _localContext: EnvironmentContext;
  private readonly _globalContext: EnvironmentContext;

  constructor(globalContext: Partial<EnvironmentContext>, options?: ParentEnvironmentOptions) {
    super();

    this._globalContext = this._sanitizeContext(globalContext);
    this._dataBuilder = options?.dataBuilder ?? null;
    this._localContext = this._sanitizeContext(options?.localContext ?? {});

    this.reset();
  }

  component(name: string): ComponentDefinition<any> | null {
    if (!isValidTag(name))
      throw new Error(`Invalid component name: '${name}'`);

    name = stringToKebabCase(name);

    return Object.hasOwn(this._localContext.components, name) ? this._localContext.components[name]
      : (Object.hasOwn(this._globalContext.components, name) ? this._globalContext.components[name] : null);
  }

  directive(name: string): DirectiveDefinition | null {
    if (!isValidDirective(name))
      throw new Error(`Invalid directive name: '${name}'`);

    if (Object.hasOwn(DIRECTIVES, name))
      return null;

    return Object.hasOwn(this._localContext.directives, name) ? this._localContext.directives[name]
      : (Object.hasOwn(this._globalContext.directives, name) ? this._globalContext.directives[name] : null);
  }

  extend(scope: EnvironmentScope): ChildEnvironment {
    return new ChildEnvironment(this, scope);
  }

  getter(code: string, ...scopes: EnvironmentScope[]): Getter<any> {
    const func = new Function(`with (this) return ${scopes.map(scope => `${scope.code} => `).join('')}(\n${code}\n);`);

    return () => {
      let value = func.call(this._data);

      for (const scope of scopes)
        value = value.call(this._data, ...scope.args);

      return value;
    };
  }

  propagate(options: ParentEnvironmentOptions): ParentEnvironment {
    return new ParentEnvironment(this._globalContext, options);
  }

  reset(): void {
    this._data = this._dataBuilder?.() ?? normaliseComponentData({});
  }

  setter(code: string, ...scopes: EnvironmentScope[]): Setter<any> {
    let argName = '';
    let regex;

    while (!argName || !regex || regex.test(code)) {
      argName = generateRandomIdentifier();
      regex = new RegExp(`(?<![A-Za-z\\d_$])${RegExp.escape(argName)}(?![A-Za-z\\d_$])`);
    }

    const func = new Function(`with (this) return ${scopes.map(scope => `${scope.code} => `).join('')}(${argName}) => void (\n${code}\n = ${argName});`);

    return (value) => {
      let setter = func.call(this._data);

      for (const scope of scopes)
        setter = setter.call(this._data, ...scope.args);

      return setter(value);
    };
  }

  private _sanitizeContext(context: Partial<EnvironmentContext>): EnvironmentContext {
    const result = {
      components: {},
      directives: {},
    } as EnvironmentContext;

    for (const name in context.components) {
      if (!isValidTag(name))
        throw new Error(`Invalid component name: '${name}'`);

      result.components[stringToKebabCase(name)] = context.components[name];
    }

    for (const name in context.directives) {
      if (!isValidDirective(name))
        throw new Error(`Invalid directive name: '${name}'`);

      result.directives[name] = context.directives[name];
    }

    return result;
  }
}
