import Application from "#/Application";
import type { Component } from "#!";

export function createApp(component: Component): Application {
  return new Application(component);
}

// Marks a branch that can't be reached. Passing anything but `never` is a compile error,
// so a switch over a union fails to build when a new member isn't handled.
export function unreachable(value: never): never {
  throw new Error(`Unhandled value: ${JSON.stringify(value)}`);
}
