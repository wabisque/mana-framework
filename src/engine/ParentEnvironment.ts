import type { Getter, Setter } from '#!';
import type {
  EnvironmentContext,
  EnvironmentDataBuilder,
  EnvironmentScope,
  NormalisedComponentData,
  ParentEnvironmentOptions,
} from '#engine';
import ChildEnvironment from '#engine/ChildEnvironment';
import Environment from '#engine/Environment';
import type { ComponentDefinition, DirectiveDefinition } from '#entity';
import { generateRandomIdentifier } from '#internal/code';
import { isValidDirective, isValidTag, normaliseComponentData } from '#internal/document';
import { DIRECTIVES } from '#internal/render';
import type { CodeExtract } from '#render';
import {
  stringIsKebabCase,
  stringIsPascalCase,
  stringToCamelCase,
  stringToKebabCase,
  stringToPascalCase
} from '#util';

export default class ParentEnvironment extends Environment {
  private readonly _dataBuilder: EnvironmentDataBuilder | null;
  private _data!: NormalisedComponentData;
  private readonly _localContext: EnvironmentContext;
  private readonly _globalContext: EnvironmentContext;

  constructor(globalContext: Partial<EnvironmentContext>, options?: ParentEnvironmentOptions) {
    super();

    this._globalContext = this._sanitizeContext(globalContext);
    this._dataBuilder = options?.dataBuilder ?? null;
    this._localContext = this._sanitizeContext(options?.localContext ?? {});

    this.reset();
  }

  component(name: string): ComponentDefinition | null {
    if (!isValidTag(name))
      throw new Error(`Invalid component name: '${name}'`);

    const kebabName = stringIsPascalCase(name) ? stringToKebabCase(name) : name;

    if (Object.hasOwn(this._localContext.components, kebabName))
      return this._localContext.components[kebabName];

    const pascalName = stringIsKebabCase(name) ? stringToPascalCase(name) : name;

    if (Object.hasOwn(this._data, pascalName))
      return this._data[pascalName];

    return this._globalContext.components[kebabName] ?? null;
  }

  directive(name: string): DirectiveDefinition | null {
    if (!isValidDirective(name))
      throw new Error(`Invalid directive name: '${name}'`);

    if (Object.hasOwn(DIRECTIVES, name))
      return null;

    if (Object.hasOwn(this._localContext.directives, name))
      return this._localContext.directives[name];

    const camelName = stringIsKebabCase(name) ? stringToCamelCase(name) : name;

    if (Object.hasOwn(this._data, camelName))
      return this._data[camelName];

    return this._globalContext.directives[name] ?? null;
  }

  extend(scope: EnvironmentScope): ChildEnvironment {
    return new ChildEnvironment(this, scope);
  }

  getter(code: CodeExtract, ...scopes: EnvironmentScope[]): Getter<any> {
    const func = new Function(`with (this) return ${scopes.map(scope => `${scope.code.value} => `).join('')}(\n${code.value}\n);`);

    return () => {
      let value = func.call(this._data);

      for (const scope of scopes)
        value = value.call(this._data, ...scope.arguments);

      return value;
    };
  }

  propagate(options: ParentEnvironmentOptions): ParentEnvironment {
    return new ParentEnvironment(this._globalContext, options);
  }

  reset(): void {
    this._data = this._dataBuilder?.() ?? normaliseComponentData({});
  }

  setter(code: CodeExtract, ...scopes: EnvironmentScope[]): Setter<any> {
    if (!code.isAccessor)
      throw new Error('Invalid setter code');

    let parameter = '';
    let regex;

    while (!parameter || !regex || regex.test(code.value)) {
      parameter = generateRandomIdentifier();
      regex = new RegExp(`(?<![A-Za-z\\d_$])${RegExp.escape(parameter)}(?![A-Za-z\\d_$])`);
    }

    const func = new Function(`with (this) return ${scopes
      .map(scope => `${scope.code.value} => `)
      .join('')}(${parameter}) => void (\n${code.value}\n = ${parameter});`);

    return (value) => {
      let apply = func.call(this._data);

      for (const scope of scopes)
        apply = apply.call(this._data, ...scope.arguments);

      apply(value);
    };
  }

  private _sanitizeContext(context: Partial<EnvironmentContext>): EnvironmentContext {
    const result: EnvironmentContext = {
      components: {},
      directives: {},
    };

    for (const key in context.components) {
      if (!isValidTag(key))
        throw new Error(`Invalid component name: '${key}'`);

      const name = stringIsPascalCase(key) ? stringToKebabCase(key) : key.toLowerCase();

      result.components[name] = context.components[key];
    }

    for (const key in context.directives) {
      if (!isValidDirective(key))
        throw new Error(`Invalid directive name: '${key}'`);

      result.directives[key] = context.directives[key];
    }

    return result;
  }
}
