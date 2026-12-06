import type { UnmountOptions } from "#renderer";
import Entity from "#renderer/Entity";

// Anything written as a tag: an element, a component, or a built-in component (an artefact). Each is made
// of entities of its own (an element's children, a component's template, a slot's content), kept in
// `children` for the console tools. Taking a tag out takes its children out first, then lets go of what
// the tag itself holds (release()).
export default abstract class TagEntity extends Entity {
  protected children: Entity[];

  constructor() {
    super();

    this.children = [];
  }

  override get entities() {
    return this.children;
  }

  unmount(options: UnmountOptions = {}) {
    for(const child of this.children)
      child.unmount(options);

    this.release(options);
  }

  // What the tag holds besides its children (its element, effects, listeners, a scope), let go once
  // they're out. Most tags hold nothing more.
  protected release(_options: UnmountOptions) {}
}
