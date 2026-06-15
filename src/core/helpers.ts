import { ComponentDefinition } from '#rendering';
import Application from './Application.ts';

export function createApp(options: ComponentDefinition): Application {
  return new Application(options);
}
