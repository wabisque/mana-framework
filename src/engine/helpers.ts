import type { ComponentData, ComponentDefinition } from '#engine';
import Application from '#engine/Application';

export function defineComponent<const TData extends ComponentData>(definition: ComponentDefinition<TData>): ComponentDefinition<TData> {
  return definition;
}

export function createApp(root: ComponentDefinition<any>): Application {
  return new Application(root);
}
