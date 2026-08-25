import type { ComponentDefinition } from '#entity';
import Application from '#engine/Application';

export function createApp(root: ComponentDefinition): Application {
  return new Application(root);
}

export function defineComponent<TDefinition extends ComponentDefinition>(definition: TDefinition): TDefinition {
  return definition;
}
