import type { Getter, Setter } from '#!';
import type { EnvironmentScope, ParentEnvironmentOptions } from '#engine';
import type ChildEnvironment from '#engine/ChildEnvironment';
import type ParentEnvironment from '#engine/ParentEnvironment';
import type { ComponentDefinition, DirectiveDefinition } from '#entity';
import type { CodeExtract } from '#rendering';

export default abstract class Environment {
  abstract component(name: string): ComponentDefinition<any> | null;

  abstract directive(name: string): DirectiveDefinition | null;

  abstract extend(scope: EnvironmentScope): ChildEnvironment;

  abstract getter(code: CodeExtract, ...scopes: EnvironmentScope[]): Getter<any>;

  abstract propagate(options: ParentEnvironmentOptions): ParentEnvironment;

  abstract setter(code: CodeExtract, ...scopes: EnvironmentScope[]): Setter<any>;
}
