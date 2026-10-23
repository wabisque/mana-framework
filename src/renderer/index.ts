import type { ComponentBindings } from "#!";
import type { ComponentRegistry } from "#internal/component";
import type { TemplateNode, TemplateNodeMap, TemplateParameter } from "#parser";
import type Entity from "#renderer/Entity";

export { default as CommentEntity } from "#renderer/CommentEntity";
export { default as ComponentEntity } from "#renderer/ComponentEntity";
export { default as ElementEntity } from "#renderer/ElementEntity";
export { default as Entity } from "#renderer/Entity";
export { default as InterpolationEntity } from "#renderer/InterpolationEntity";
export { default as Renderer } from "#renderer/Renderer";
export { default as TextEntity } from "#renderer/TextEntity";

export type EntityBuilder<TNode extends TemplateNode = TemplateNode> = (node: TNode, scope: RenderScope) => Entity;

export type EntityBuilderMap = { [TKey in keyof TemplateNodeMap]: EntityBuilder<TemplateNodeMap[TKey]> };

// What a template is built against. Each component instance makes one for its own template;
// an element's children share the scope of the template they're written in.
export interface RenderScope {
  bindings: ComponentBindings;     // what the owning component's setup() returned
  components: ComponentRegistry;   // the owning component's local components
  globals: ComponentRegistry;      // the app-wide ones
}

// What a component instance is handed: the tag it was used at, or, for the root, which has no tag,
// just the template read from its mount target. So the tag's fields are optional here.
export interface ComponentUsage extends Partial<TagUsage> {
  template?: string;
}

// What a component tag carried where it was used. Kept for props (C2), slots (C9) and
// attribute fallthrough (C10); nothing reads it yet.
export interface TagUsage {
  parameters: readonly TemplateParameter[];
  children: readonly TemplateNode[];
}
