import type { TemplateArtefact } from "@mana-js/parser";
import { normaliseDirectiveSegment } from "@mana-js/parser/internal/directive";
import { Effect } from "@mana-js/reactivity";
import { reactive } from "@mana-js/reactivity/internal/reactive";
import type { RenderScope } from "#renderer";
import ArtefactEntity from "#renderer/ArtefactEntity";
import Evaluator from "#renderer/Evaluator";
import Renderer from "#renderer/Renderer";

// `<Slot>` (C9): where a component's template shows the content its tag gave it. `name="…"` picks the
// slot ("default" when left out). The content is built in the scope it was written in, the parent's.
// With no content for it, the slot shows its own children instead (the fallback), in the component's
// scope. Like `<Template>`, it has no element of its own: its entities go where it stands.
export default class SlotEntity extends ArtefactEntity {
  private readonly effects: Effect[];

  // A scoped slot passes its other attributes to the content as props (`<Slot :item="row">`, then
  // `<Template #default="slot">{{ slot.item }}</Template>`). They're a reactive object kept in step by an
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

  // The props of a scoped slot stop following the component once the content is out.
  protected override release() {
    for(const effect of this.effects)
      effect.dispose();
  }
}
