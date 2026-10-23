import type { TemplateNode, TemplateNodeMap } from "#parser";
import type Entity from "#renderer/Entity";

export { default as CommentEntity } from "#renderer/CommentEntity";
export { default as ComponentEntity } from "#renderer/ComponentEntity";
export { default as ElementEntity } from "#renderer/ElementEntity";
export { default as Entity } from "#renderer/Entity";
export { default as InterpolationEntity } from "#renderer/InterpolationEntity";
export { default as Renderer } from "#renderer/Renderer";
export { default as TextEntity } from "#renderer/TextEntity";

export type EntityBuilder<TNode extends TemplateNode = TemplateNode> = (node: TNode) => Entity;

export type EntityBuilderMap = { [TKey in keyof TemplateNodeMap]: EntityBuilder<TemplateNodeMap[TKey]> };
