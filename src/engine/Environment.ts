import type { Getter, Setter } from '#!';
import type {
  ComponentData,
  ComponentDefinition,
  DirectiveDefinition,
  EnvironmentScope,
  ParentEnvironmentOptions,
} from '#engine';
import type ChildEnvironment from '#engine/ChildEnvironment';
import type ParentEnvironment from '#engine/ParentEnvironment';

export default abstract class Environment {
  abstract component(name: string): ComponentDefinition<any> | null;

  abstract directive(name: string): DirectiveDefinition | null;

  abstract extend(scope: EnvironmentScope): ChildEnvironment;

  abstract getter(code: string, ...scopes: EnvironmentScope[]): Getter<any>;

  abstract propagate(options: ParentEnvironmentOptions): ParentEnvironment;

  abstract setter(code: string, ...scopes: EnvironmentScope[]): Setter<any>;
}
