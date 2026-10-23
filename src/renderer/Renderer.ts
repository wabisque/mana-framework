import type { TemplateNode, TemplateNodeMap } from "#parser";
import TemplateParser from "#parser/TemplateParser";
import type { EntityBuilderMap } from "#renderer";
import CommentEntity from "#renderer/CommentEntity";
import ElementEntity from "#renderer/ElementEntity";
import type Entity from "#renderer/Entity";
import InterpolationEntity from "#renderer/InterpolationEntity";
import TextEntity from "#renderer/TextEntity";

export default class Renderer {
  private static readonly builders: EntityBuilderMap = {
    comment(node) {
      return new CommentEntity(node.content);
    },
    element(node) {
      return new ElementEntity(node.startTag.name, node.parameters, node.children);
    },
    interpolation(node) {
      return new InterpolationEntity(node.value);
    },
    text(node) {
      return new TextEntity(node.content);
    },
  };

  static exec(template: string, start?: number): Entity[];
  static exec(nodes: readonly TemplateNode[]): Entity[];
  static exec(templateOrNodes: string | readonly TemplateNode[], start = 0): Entity[] {
    const nodes = typeof templateOrNodes == "string"
      ? TemplateParser.exec(templateOrNodes, start).nodes
      : templateOrNodes;

    return nodes.map(node => Renderer.build(node.type, node));
  }

  // Same pattern as the parsers' refine(): one shared TNodeType proves builder and node match.
  private static build<TNodeType extends keyof TemplateNodeMap>(type: TNodeType, node: TemplateNodeMap[TNodeType]): Entity {
    return Renderer.builders[type](node);
  }
}
