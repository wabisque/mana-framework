import type { ComponentDefinition } from '#engine';
import Application from '#engine/Application';

export function createApp(root: ComponentDefinition): Application {
  return new Application(root);
}
