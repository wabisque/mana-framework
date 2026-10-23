import type { Entity } from "#renderer";

export { default as Application } from "#/Application";

export * from "#parser";
export * from "#reactivity";
export * from "#renderer";
export * from "#utilities";

// Everything that only exists while the app is mounted, kept together so one check covers all of it.
export interface ApplicationMount {
  entity: Entity;
  entrails: Element[];
  target: HTMLElement;
}

export interface Component {
  // Components this template uses, by the name its tags refer to: `{ TextField }` serves both
  // `<TextField>` and `<text-field>`. Looked up before the app-wide ones.
  components?: Readonly<Record<string, Component>>;
  // Runs once per instance and returns what the template can use (R1). Props arrive with C2.
  setup?: () => ComponentBindings;
  template?: string;
}

// What setup() hands its template: refs, reactive objects, functions and plain values, by name.
export type ComponentBindings = Readonly<Record<string, unknown>>;
