import type { Component } from "#!";
import type { RenderScope } from "#renderer";
import { normaliseTag } from "#utilities/dom";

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
