import { Application, Component } from "#!";

export function createApp(component: Component): Application {
  return new Application(component);
}
