import { resolveComponent } from "#internal/component";
import { isHTMLTag } from "#internal/element";
import type { TemplateNode, TemplateNodeMap } from "#parser";
import { TemplateParser } from "#parser";
import type { Entity, EntityBuilderMap, RenderScope } from "#renderer";
import CommentEntity from "#renderer/CommentEntity";
import ComponentEntity from "#renderer/ComponentEntity";
import ConditionalEntity from "#renderer/ConditionalEntity";
import ElementEntity from "#renderer/ElementEntity";
import InterpolationEntity from "#renderer/InterpolationEntity";
import TextEntity from "#renderer/TextEntity";

export default class Renderer {
  private static readonly builders: EntityBuilderMap = {
    artefact(node) {
      throw new Error(`Unimplemented artefact entity for <${node.startTag.tagName}>.`);
    },
    comment(node) {
      return new CommentEntity(node.content);
    },
    // The parser already grouped the chain (m-if, then any m-else-if and m-else).
    conditional(node, scope) {
      return new ConditionalEntity(node, scope);
    },
    // The lexer already applied C1's lookup order, so a component node is looked up (local, then
    // app-wide). One that isn't registered falls back to an element.
    component(node, scope) {
      const { name, tagName: tag } = node.startTag;
      const definition = resolveComponent(scope, name);

      if(definition)
        return new ComponentEntity(definition, scope, node);

      // An unregistered <Button> quietly becomes <button>; anything else is probably a mistake,
      // or a custom element, so it's built as-is with a warning.
      if(!isHTMLTag(name))
        console.warn(`[mana] <${tag}> isn't a registered component; rendering it as an element.`);

      return new ElementEntity(name, scope, node);
    },
    element(node, scope) {
      return new ElementEntity(node.startTag.name, scope, node);
    },
    interpolation(node, scope) {
      return new InterpolationEntity(node.value, scope);
    },
    text(node) {
      return new TextEntity(node.content);
    },
  };

  static exec(template: string, scope: RenderScope, start?: number): Entity[];
  static exec(nodes: readonly TemplateNode[], scope: RenderScope): Entity[];
  static exec(templateOrNodes: string | readonly TemplateNode[], scope: RenderScope, start = 0): Entity[] {
    const nodes = typeof templateOrNodes == "string"
      ? TemplateParser.exec(templateOrNodes, start).nodes
      : templateOrNodes;

    return nodes.map(node => Renderer.build(node.type, node, scope));
  }

  // Same pattern as the parsers' refine(): one shared TNodeType proves builder and node match.
  private static build<TNodeType extends keyof TemplateNodeMap>(type: TNodeType, node: TemplateNodeMap[TNodeType], scope: RenderScope): Entity {
    return Renderer.builders[type](node, scope);
  }
}
