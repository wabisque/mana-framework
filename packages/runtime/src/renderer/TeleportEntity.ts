import type { TemplateArtefact } from "@mana-js/parser";
import { Effect } from "@mana-js/reactivity";
import { untrack } from "@mana-js/reactivity/internal/tracking";
import { DEVELOPMENT } from "@mana-js/shared/mode";
import { findAttributeParameter, readAttributeParameter } from "#internal/attribute";
import type { RenderScope, UnmountOptions } from "#renderer";
import ArtefactEntity from "#renderer/ArtefactEntity";
import Renderer from "#renderer/Renderer";

// `<Teleport to="body">`: renders its children somewhere else in the page (C7), at the end of the element
// `to` names (a selector, or an element bound with `:to`), while they stay part of the component that
// wrote them: same bindings, same scope, same provide/inject, and they go when it goes. Toasts and modals
// use it to get out from under their parents' overflow and stacking. An empty comment marks its place;
// with `disabled`, the children render there instead. `to` and `disabled` can be bound, and the children
// move when they change. A target that can't be found renders in place, with a warning.
export default class TeleportEntity extends ArtefactEntity {

  private readonly anchor;
  private readonly effect;
  private away: boolean;
  private target: { to: unknown; disabled: boolean };

  constructor(node: TemplateArtefact, scope: RenderScope) {
    super();

    this.anchor = document.createComment("teleport");
    // What it moves elsewhere in the page isn't at any template's root, whatever the Teleport's place (F3).
    this.children = Renderer.exec(node.children, { ...scope, rootMarks: [] });
    this.target = { to: undefined, disabled: false };
    this.away = false;

    const to = findAttributeParameter(node, "to");
    const disabled = findAttributeParameter(node, "disabled");

    if(DEVELOPMENT && !to)
      console.warn(`[mana] <Teleport> at ${node.startTag.start} has no "to", so its children render in place.`);

    // The effect only reads `to` and `disabled`; moving the children is untracked.
    this.effect = new Effect(() => {
      const target = {
        to: readAttributeParameter(to, scope),
        disabled: disabled != null && (disabled.type == "attribute" || Boolean(readAttributeParameter(disabled, scope))),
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

  // Its children are elsewhere when they've gone to their target; otherwise they come before its anchor.
  override first() {
    return this.away ? this.anchor : super.first() ?? this.anchor;
  }

  override owns(node: Node) {
    return node == this.anchor;
  }

  // What it holds is elsewhere on the page (its target), so it's always taken out node by node, whatever
  // happens to the element around the teleport; only its anchor goes with that element.
  override unmount(options: UnmountOptions = {}) {
    for(const child of this.children)
      child.unmount();

    this.release(options);
  }

  protected override release(options: UnmountOptions) {
    this.effect.dispose();

    if(!options.detached)
      this.anchor.remove();
  }

  // Puts the children where they belong now: at the end of the target, or before the anchor when disabled
  // or when the target can't be found. Mounting a mounted entity moves its nodes.
  private place() {
    const destination = this.resolve();

    this.away = destination != null;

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

    if(DEVELOPMENT)
      console.warn(`[mana] <Teleport to="${String(to)}">: no such element, so its children render in place.`);

    return null;
  }
}
