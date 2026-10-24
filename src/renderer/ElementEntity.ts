import { unreachable } from "#internal/core";
import { applyAttribute, normaliseClass } from "#internal/dom";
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

    let staticClass = "";

    for(const parameter of usage.parameters) {
      switch(parameter.type) {
        case "attribute":
          if(parameter.key == "class")
            staticClass = parameter.value ?? "";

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
        this.bind(parameter, scope, staticClass);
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

  // `:name="value"`: an effect keeps the attribute in step with the value. `:class` keeps the static
  // `class` and adds its own classes to it.
  private bind(directive: TemplateBindDirective, scope: RenderScope, staticClass: string) {
    const { argument, value } = directive;
    const context = directive.source.trim();

    if(argument == null || value == null) {
      console.warn(`[mana] ${context} needs both a name and a value for now (at ${directive.start}).`);

      return;
    }

    this.effects.push(new Effect(() => {
      const result = Evaluator.attempt(value.node, scope.environment, context);

      if(argument == "class")
        applyAttribute(this.root, "class", [staticClass, normaliseClass(result)].filter(Boolean).join(" ") || null);
      else
        applyAttribute(this.root, argument, result);
    }));
  }
}
