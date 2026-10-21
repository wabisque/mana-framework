import { Application, type Component } from "#!";

export function createApp(component: Component): Application {
  return new Application(component);
}
