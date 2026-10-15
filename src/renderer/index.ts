import { Node } from "#parser";
import Entity from "#renderer/Entity";

export { default as CommentEntity } from "#renderer/CommentEntity";
export { default as ComponentEntity } from "#renderer/ComponentEntity";
export { default as ElementEntity } from "#renderer/ElementEntity";
export { default as Entity } from "#renderer/Entity";
export { default as Renderer } from "#renderer/Renderer";
export { default as TextEntity } from "#renderer/TextEntity";

export type Builder<TNode extends Node = Node> = (node: TNode) => Entity;
