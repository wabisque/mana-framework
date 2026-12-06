import type { TemplateNode, TemplateNodeMap, TemplateTag } from "@mana-js/parser";
import { TemplateParser } from "@mana-js/parser";
import { boundKey, hasForDirective } from "@mana-js/parser/internal/directive";
import { ARTEFACT_TAGS, isDefinedCustomElement, isHTMLTag, isSvgTag } from "@mana-js/parser/internal/element";
import { isHTMLWhitespace } from "@mana-js/parser/internal/html";
import { isMember, unreachable } from "@mana-js/shared";
import { DEVELOPMENT } from "@mana-js/shared/mode";
import { resolveComponent } from "#internal/component";
import type {
  Entity,
  EntityBuilderMap,
  InheritedParameters,
  RenderScope,
} from "#renderer";
import CommentEntity from "#renderer/CommentEntity";
import ComponentEntity from "#renderer/ComponentEntity";
import ConditionalEntity from "#renderer/ConditionalEntity";
import DynamicEntity from "#renderer/DynamicEntity";
import ElementEntity from "#renderer/ElementEntity";
import InterpolationEntity from "#renderer/InterpolationEntity";
import KeepAliveEntity from "#renderer/KeepAliveEntity";
import KeyedEntity from "#renderer/KeyedEntity";
import ListEntity from "#renderer/ListEntity";
import SlotEntity from "#renderer/SlotEntity";
import TeleportEntity from "#renderer/TeleportEntity";
import TemplateEntity from "#renderer/TemplateEntity";
import TextEntity from "#renderer/TextEntity";

export default class Renderer {
  private static readonly builders: EntityBuilderMap = {
    // The built-in components, by normalised name: `<Component :is>`, `<KeepAlive>` (C14), `<Slot>` (C9),
    // `<Teleport>` (C7) and `<Template>`.
    // Only `<Component>` takes what a component passes on, since it renders a component or an element in
    // its place, and `<KeepAlive>`, which hands it to the `<Component :is>` inside.
    artefact(node, scope, inherited) {
      const { name, tagName } = node.startTag;

      if(!isMember(ARTEFACT_TAGS, name))
        throw new Error(`<${tagName}> isn't a built-in component.`);

      switch(name) {
        case "component":
          return new DynamicEntity(node, scope, { inherited });
        case "keep-alive":
          return new KeepAliveEntity(node, scope, inherited);
        case "slot":
          return new SlotEntity(node, scope);
        case "teleport":
          return new TeleportEntity(node, scope);
        case "template":
          return new TemplateEntity(node, scope);
        default:
          return unreachable(name);
      }
    },
    comment(node) {
      return new CommentEntity(node.content);
    },
    // The parser already grouped the chain (m-if, then any m-else-if and m-else).
    conditional(node, scope, inherited) {
      return new ConditionalEntity(node, scope, inherited);
    },
    // The lexer already applied C1's lookup order, so a component node is looked up (local, then
    // app-wide). One that isn't registered falls back to an element. `<svg>`, and a lowercase tag inside
    // one, is an SVG element, never looked up (R13).
    component(node, scope, inherited) {
      const { name, tagName: tag } = node.startTag;

      if(isSvgTag(tag, scope.svg === true))
        return new ElementEntity(tag, scope, node, inherited);

      const definition = resolveComponent(scope, name);

      if(definition)
        return new ComponentEntity(definition, scope, { usage: node, inherited });

      // An unregistered <Button> quietly becomes <button>, and a custom element the page has defined is
      // built as it is. Anything else is probably a mistake, so it's built as-is with a warning (inside an
      // <svg>, it isn't an SVG element). A custom element defined only later still warns.
      if(DEVELOPMENT && !isHTMLTag(name) && !isDefinedCustomElement(tag))
        console.warn(scope.svg === true
          ? `[mana] <${tag}> isn't an SVG element or a registered component; rendering it as an HTML element.`
          : `[mana] <${tag}> isn't a registered component; rendering it as an element.`);

      return new ElementEntity(name, scope, node, inherited);
    },
    element(node, scope, inherited) {
      const { name, tagName: tag } = node.startTag;

      return new ElementEntity(isSvgTag(tag, scope.svg === true) ? tag : name, scope, node, inherited);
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
      ? TemplateParser.exec(templateOrNodes, { start }).nodes
      : templateOrNodes;

    return nodes.map(node => Renderer.node(node, scope, []));
  }

  // One node, given what its component passes on (an m-if branch at a component's root). A tag with
  // m-for becomes a list of rows (R7); inside an m-if chain, the branch is decided first, as in Vue. A tag
  // with a bound `:key` (outside m-for, whose rows it keys) is rebuilt whenever the key changes (C19).
  static node(node: TemplateNode, scope: RenderScope, inherited: readonly InheritedParameters[]): Entity {
    if(node.type == "artefact" || node.type == "component" || node.type == "element") {
      if(hasForDirective(node))
        return new ListEntity(node, scope, inherited);

      const key = boundKey(node);

      if(key)
        return new KeyedEntity(node, key, scope, inherited);
    }

    return Renderer.build(node.type, node, scope, inherited);
  }

  // One m-for row, or a keyed tag (C19): the tag itself, without looping or keying again.
  static row(node: TemplateTag, scope: RenderScope, inherited: readonly InheritedParameters[]) {
    return Renderer.build(node.type, node, scope, inherited);
  }

  // A component's template (C10): built like any other, except that what the component passes on goes
  // to its root, when it has exactly one (whitespace and comments aside), as in Vue. With several roots,
  // nothing is passed on, with a warning, unless the component sets `inheritAttrs: false`.
  static root(template: string, scope: RenderScope, inherited: readonly InheritedParameters[], tag: string) {
    const { nodes } = TemplateParser.exec(template);
    const roots = nodes.filter(node => node.type != "comment" && (node.type != "text" || !isHTMLWhitespace(node.content)));
    const [root] = roots;
    // An m-for root is several rows, so it doesn't count as a single root. `<Component :is>` stands for
    // the component or element it renders, so it counts as one, and so does a `<KeepAlive>` around one.
    const element = root?.type == "element" || root?.type == "component" || (root?.type == "artefact" && (root.startTag.name == "component" || root.startTag.name == "keep-alive")) ? root : null;
    const single = roots.length == 1 && (root?.type == "conditional" || (element != null && !hasForDirective(element)));

    if(!single && inherited.some(group => group.parameters.length)) {
      const names = inherited.flatMap(group => group.parameters.map(parameter => parameter.source.trim().split("=")[0]));

      if(DEVELOPMENT)
        console.warn(`[mana] <${tag}> has no single root, so ${names.join(", ")} on its tag can't be passed on (C10). Set inheritAttrs: false if that's intended.`);
    }

    return nodes.map(node => Renderer.node(node, scope, single && node === root ? inherited : []));
  }

  // Same pattern as the parsers' refine(): one shared TNodeType proves builder and node match.
  private static build<TNodeType extends keyof TemplateNodeMap>(type: TNodeType, node: TemplateNodeMap[TNodeType], scope: RenderScope, inherited: readonly InheritedParameters[]): Entity {
    return Renderer.builders[type](node, scope, inherited);
  }
}
