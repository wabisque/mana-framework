import { Application } from "#core";
import type {
  Component,
  ComponentPropDefinitionMap,
  DefinedComponent,
} from "#core";

export function createApp(component: Component) {
  return new Application(component);
}

// Hands the component back as it is. It exists for TypeScript: a call is the only place it infers a type
// from an argument, so here the props the definition declares become setup()'s parameter type, and its
// events what emit() accepts.
export function defineComponent<
  const TProps extends ComponentPropDefinitionMap = Record<never, never>,
  const TEvents extends readonly string[] = []
>(component: DefinedComponent<TProps, TEvents>) {
  return component;
}
