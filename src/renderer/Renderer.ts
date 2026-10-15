import { Node, Parser } from "#parser";
import { Builder } from "#renderer";
import CommentEntity from "#renderer/CommentEntity";
import ElementEntity from "#renderer/ElementEntity";
import type Entity from "#renderer/Entity";
import TextEntity from "#renderer/TextEntity";

export default class Renderer {
  private static instance?: Renderer;

  private static readonly builders: { [K in Node["type"]]: Builder<Extract<Node, { type: K }>> } = {
    comment(node) {
      return new CommentEntity(node.content);
    },
    element(node) {
      return new ElementEntity(node.name, node.parameters, node.children);
    },
    text(node) {
      return new TextEntity(node.content);
    }
  };

  static render(template: string): Entity[];
  static render(nodes: Node[]): Entity[];
  static render(templateOrNodes: string | Node[]) {
    return Array.isArray(templateOrNodes)
      ? new Renderer().render(templateOrNodes)
      : new Renderer().render(templateOrNodes);
  }

  constructor() {
    if(Renderer.instance)
      return Renderer.instance;

    Renderer.instance = this;
  }

  render(template: string): Entity[];
  render(nodes: Node[]): Entity[];
  render(templateOrNodes: string | Node[]) {
    const entities = Array<Entity>();
    const nodes = Array.isArray(templateOrNodes)
      ? templateOrNodes
      : new Parser(templateOrNodes).execute();

    for(const node of nodes)
      entities.push((Renderer.builders[node.type] as Builder<Node>)(node));
    
    return entities;
  }
}
