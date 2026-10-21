import { TemplateParser, type TemplateNode, type TemplateNodeMap } from "#parser";
import type { EntityBuilderMap } from "#renderer";
import CommentEntity from "#renderer/CommentEntity";
import ElementEntity from "#renderer/ElementEntity";
import type Entity from "#renderer/Entity";
import InterpolationEntity from "#renderer/InterpolationEntity";
import TextEntity from "#renderer/TextEntity";

export default class Renderer {
  private static instance?: Renderer;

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
    }
  };

  constructor() {
    if(Renderer.instance)
      return Renderer.instance;

    Renderer.instance = this;
  }

  private static build<TNodeType extends keyof TemplateNodeMap>(type: TNodeType, node: TemplateNodeMap[TNodeType]) {
    return Renderer.builders[type](node);
  }

  static render(template: string, start?: number): Entity[];
  static render(nodes: TemplateNode[]): Entity[];
  static render(templateOrNodes: string | TemplateNode[], start = 0) {
    return typeof templateOrNodes == "string"
      ? new Renderer().render(templateOrNodes, start)
      : new Renderer().render(templateOrNodes);
  }

  render(template: string, start?: number): Entity[];
  render(nodes: TemplateNode[]): Entity[];
  render(templateOrNodes: string | TemplateNode[], start = 0) {
    const entities = Array<Entity>();
    const nodes = typeof templateOrNodes == "string"
      ? new TemplateParser(templateOrNodes, start).execute()
      : templateOrNodes;

    for(const node of nodes)
      entities.push(Renderer.build(node.type, node));
    
    return entities;
  }
}
