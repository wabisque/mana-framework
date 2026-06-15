import { ComponentRegistry, type Directive, EntityProxiedContext } from '#rendering';

export interface EnvironmentContext {
  components: ComponentRegistry;
  directives: Directive[];
}

export interface EnvironmentOptions {
  components?: ComponentRegistry;
  context?: EntityProxiedContext;
}
