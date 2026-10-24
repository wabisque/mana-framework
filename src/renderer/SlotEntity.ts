import { normaliseDirectiveSegment } from "#internal/directive";
import { reactive } from "#internal/reactive";
import type { TemplateArtefact } from "#parser";
import { Effect } from "#reactivity";
import type { RenderScope } from "#renderer";
import Entity from "#renderer/Entity";
import Evaluator from "#renderer/Evaluator";
import Renderer from "#renderer/Renderer";

// `<slot>` (C9): where a component's template shows the content its tag gave it. `name="…"` picks the
// slot ("default" when left out). The content is built in the scope it was written in, the parent's.
// With no content for it, the slot shows its own children instead (the fallback), in the component's
// scope. Like `<template>`, it has no element of its own: its entities go where it stands.
export default class SlotEntity extends Entity {
  private readonly children: Entity[];
  private readonly effects: Effect[];

  // A scoped slot passes its other attributes to the content as props (`<slot :item="row">`, then
  // `<template #default="slot">{{ slot.item }}</template>`). They're a reactive object kept in step by an
  // effect each, so the content follows the component's state.
  constructor(node: TemplateArtefact, scope: RenderScope) {
    super();

    this.effects = [];

    let name = "default";

    for(const parameter of node.parameters) {
      if(parameter.type == "attribute" && parameter.key == "name")
        name = parameter.value ?? "default";
    }

    const content = scope.slots.get(name);

    if(!content) {
      this.children = Renderer.exec(node.children, scope);

      return;
    }

    let { environment } = content.scope;

    if(content.props) {
      const props = reactive<Record<string, unknown>>({});

      for(const parameter of node.parameters) {
        if(parameter.type == "attribute" && parameter.key != "name")
          props[normaliseDirectiveSegment(parameter.key)] = parameter.value ?? "";
        else if(parameter.type == "directive" && !parameter.isCustom && parameter.name == "bind" && parameter.argument != null) {
          const key = normaliseDirectiveSegment(parameter.argument);
          const { value } = parameter;
          const context = parameter.source.trim();

          this.effects.push(new Effect(() => {
            props[key] = Evaluator.attempt(value.node, scope.environment, context);
          }));
        }
      }

      environment = environment.extend(new Map([[content.props.name, props]]));
    }

    this.children = Renderer.exec(content.nodes, { ...content.scope, environment });
  }

  override get entities() {
    return this.children;
  }

  mount(parent: ParentNode, anchor: Node | null = null) {
    for(const child of this.children)
      child.mount(parent, anchor);
  }

  unmount() {
    for(const child of this.children)
      child.unmount();

    for(const effect of this.effects)
      effect.dispose();
  }
}
