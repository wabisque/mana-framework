import type { Getter, Setter } from '#!';
import type {
  ComponentDefinition,
  DirectiveDefinition,
  EnvironmentScope,
  ParentEnvironmentOptions,
} from '#engine';
import Environment from '#engine/Environment';
import type ParentEnvironment from '#engine/ParentEnvironment';

export default class ChildEnvironment extends Environment {
  private readonly _parent: Environment;
  private readonly _scope: EnvironmentScope;

  constructor(parent: Environment, scope: EnvironmentScope) {
    super();

    this._parent = parent;
    this._scope = scope;
  }

  component(name: string): ComponentDefinition | null {
    return this._parent.component(name);
  }

  directive(name: string): DirectiveDefinition | null {
    return this._parent.directive(name);
  }

  extend(scope: EnvironmentScope): ChildEnvironment {
    return new ChildEnvironment(this, scope);
  }

  propagate(options: ParentEnvironmentOptions): ParentEnvironment {
    return this._parent.propagate(options);
  }

  getter(code: string, ...scopes: EnvironmentScope[]): Getter<any> {
    return this._parent.getter(code, this._scope, ...scopes);
  }

  setter(code: string, ...scopes: EnvironmentScope[]): Setter<any> {
    return this._parent.setter(code, this._scope, ...scopes);
  }
}
