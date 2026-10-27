import type { Component } from "#!";
import { normaliseTag } from "#internal/element";
import type { RenderScope } from "#renderer";

// A registry keyed by normalised name, so `<TextField>` and `<text-field>` both find "TextField".
export type ComponentRegistry = ReadonlyMap<string, Component>;

export function createComponentRegistry(components: Readonly<Record<string, Component>> = {}): ComponentRegistry {
  return new Map(
    Object
      .entries(components)
      .map(([name, definition]) => [normaliseTag(name), definition] as const),
  );
}

// Local components first, then app-wide ones.
export function resolveComponent(scope: RenderScope, name: string) {
  return scope.components.get(name) ?? scope.globals.get(name) ?? null;
}

// Whether a value can be used as a component definition: any plain object, since every field of one is
// optional. For `<component :is>`, where the value comes from a template expression.
export function isComponentDefinition(value: unknown): value is Component {
  return typeof value == "object" && value != null && !Array.isArray(value);
}
