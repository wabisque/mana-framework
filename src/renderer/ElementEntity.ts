import { unreachable } from "#internal/core";
import type { DirectiveDefinition } from "#internal/directive";
import { attributeMerger, DEFINITIONS } from "#internal/directive";
import { applyAttribute } from "#internal/dom";
import type { TemplateBindDirective } from "#parser";
import { Effect } from "#reactivity";
import type { RenderScope, TagUsage } from "#renderer";
import Entity from "#renderer/Entity";
import Evaluator from "#renderer/Evaluator";
import Renderer from "#renderer/Renderer";

export default class ElementEntity extends Entity {
  private readonly children;
  private readonly effects: Effect[];
  private readonly root;

  // The element is complete before it's mounted: its static attributes first, then one effect per bound
  // attribute (each runs at once), then its children.
  constructor(name: string, scope: RenderScope, usage: TagUsage) {
    super();

    this.root = document.createElement(name);
    this.effects = [];

    // What each plain attribute was written as, for the bindings that merge with it (`class`, `style`).
    const written = new Map<string, string>();

    for(const parameter of usage.parameters) {
      switch(parameter.type) {
        case "attribute":
          written.set(parameter.key, parameter.value ?? "");

          this.root.setAttribute(parameter.key, parameter.value ?? "");
          break;
        case "directive":
          break;
        default:
          unreachable(parameter);
      }
    }

    // Other directives (m-if, @event, m-model) take effect as they arrive (R6, R5, R8).
    for(const parameter of usage.parameters) {
      if(parameter.type == "directive" && !parameter.isCustom && parameter.name == "bind")
        this.bind(parameter, scope, written);
    }

    this.children = Renderer.exec(usage.children, scope);
  }

  mount(parent: ParentNode, anchor: Node | null = null) {
    for(const child of this.children)
      child.mount(this.root);

    parent.insertBefore(this.root, anchor);
  }

  // Once taken out, the element is done: its bindings stop at once.
  unmount() {
    for(const child of this.children)
      child.unmount();

    this.root.remove();

    for(const effect of this.effects)
      effect.dispose();
  }

  // `:name="value"`: an effect keeps the attribute in step with the value. Where m-bind's definition
  // has a merger for the attribute (`class`, `style`), the written value and the bound one are combined.
  private bind(directive: TemplateBindDirective, scope: RenderScope, written: ReadonlyMap<string, string>) {
    const { argument, value } = directive;
    const context = directive.source.trim();

    // m-bind="object" (no name) spreads the object's keys as attributes; not yet.
    if(argument == null) {
      console.warn(`[mana] ${context}: spreading an object with m-bind isn't supported yet (at ${directive.start}).`);

      return;
    }

    const definition: DirectiveDefinition = DEFINITIONS.bind;
    const merge = attributeMerger(definition, argument);

    this.effects.push(new Effect(() => {
      const result = Evaluator.attempt(value.node, scope.environment, context);

      applyAttribute(this.root, argument, merge ? merge(written.get(argument) ?? "", result) : result);
    }));
  }
}
