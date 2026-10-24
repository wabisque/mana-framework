import type { TemplateArtefact } from "#parser";
import type { RenderScope } from "#renderer";
import Entity from "#renderer/Entity";
import Renderer from "#renderer/Renderer";

// `<template>`: a group of nodes with no element of its own, so `<template m-if="…">` shows or hides
// several at once. Its entities go where it stands.
export default class TemplateEntity extends Entity {
  private readonly children: Entity[];

  constructor(node: TemplateArtefact, scope: RenderScope) {
    super();

    this.children = Renderer.exec(node.children, scope);
  }

  override get entities() {
    return this.children;
  }

  mount(parent: ParentNode, anchor: Node | null = null) {
    for(const child of this.children)
      child.mount(parent, anchor);
  }

  unmount() {
    for(const child of this.children)
      child.unmount();
  }
}
