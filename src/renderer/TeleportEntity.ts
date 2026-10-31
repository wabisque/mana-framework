import { untrack } from "#internal/tracking";
import type {
  TemplateArtefact,
  TemplateAttribute,
  TemplateBindDirective,
} from "#parser";
import { Effect } from "#reactivity";
import type { RenderScope } from "#renderer";
import ArtefactEntity from "#renderer/ArtefactEntity";
import Evaluator from "#renderer/Evaluator";
import Renderer from "#renderer/Renderer";

// `<Teleport to="body">`: renders its children somewhere else in the page (C7), at the end of the element
// `to` names (a selector, or an element bound with `:to`), while they stay part of the component that
// wrote them: same bindings, same scope, same provide/inject, and they go when it goes. Toasts and modals
// use it to get out from under their parents' overflow and stacking. An empty comment marks its place;
// with `disabled`, the children render there instead. `to` and `disabled` can be bound, and the children
// move when they change. A target that can't be found renders in place, with a warning.
export default class TeleportEntity extends ArtefactEntity {
  // The parameter that sets `name`, written or bound.
  private static parameter(node: TemplateArtefact, name: string) {
    return node.parameters.find((parameter): parameter is TemplateAttribute | TemplateBindDirective => parameter.type == "attribute"
      ? parameter.key == name
      : !parameter.isCustom && parameter.name == "bind" && parameter.argument == name);
  }

  private static read(parameter: TemplateAttribute | TemplateBindDirective | undefined, scope: RenderScope) {
    if(!parameter)
      return undefined;

    return parameter.type == "attribute"
      ? parameter.value ?? ""
      : Evaluator.attempt(parameter.value.node, scope.environment, parameter.source.trim());
  }

  private readonly anchor;
  private readonly effect;
  private target: { to: unknown; disabled: boolean };

  constructor(node: TemplateArtefact, scope: RenderScope) {
    super();

    this.anchor = document.createComment("teleport");
    this.children = Renderer.exec(node.children, scope);
    this.target = { to: undefined, disabled: false };

    const to = TeleportEntity.parameter(node, "to");
    const disabled = TeleportEntity.parameter(node, "disabled");

    if(!to)
      console.warn(`[mana] <Teleport> at ${node.startTag.start} has no "to", so its children render in place.`);

    // The effect only reads `to` and `disabled`; moving the children is untracked.
    this.effect = new Effect(() => {
      const target = {
        to: TeleportEntity.read(to, scope),
        disabled: disabled != null && (disabled.type == "attribute" || Boolean(TeleportEntity.read(disabled, scope))),
      };

      untrack(() => {
        this.target = target;

        if(this.anchor.parentNode)
          this.place();
      });
    });
  }

  // The anchor goes where the tag stands; the children go to the target.
  override mount(parent: ParentNode, anchor: Node | null = null) {
    parent.insertBefore(this.anchor, anchor);
    this.place();
  }

  override owns(node: Node) {
    return node == this.anchor;
  }

  protected override release() {
    this.effect.dispose();
    this.anchor.remove();
  }

  // Puts the children where they belong now: at the end of the target, or before the anchor when disabled
  // or when the target can't be found. Mounting a mounted entity moves its nodes.
  private place() {
    const destination = this.resolve();

    if(destination) {
      super.mount(destination, null);

      return;
    }

    const parent = this.anchor.parentNode;

    if(parent)
      super.mount(parent, this.anchor);
  }

  private resolve(): ParentNode | null {
    const { to, disabled } = this.target;

    if(disabled || to == null)
      return null;

    const found = typeof to == "string" ? document.querySelector(to) : to;

    if(found instanceof Element)
      return found;

    console.warn(`[mana] <Teleport to="${String(to)}">: no such element, so its children render in place.`);

    return null;
  }
}
