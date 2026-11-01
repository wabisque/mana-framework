import type { Component } from "#!";
import { isComponentDefinition, resolveComponent } from "#internal/component";
import { isHTMLTag, isSvgTag, normaliseTag } from "#internal/element";
import { untrack } from "#internal/tracking";
import type {
  TemplateArtefact,
  TemplateAttribute,
  TemplateBindDirective,
  TemplateParameter,
} from "#parser";
import { Effect, Scope } from "#reactivity";
import type {
  ComponentUsage,
  InheritedParameters,
  RenderScope,
  TagUsage,
} from "#renderer";
import ArtefactEntity from "#renderer/ArtefactEntity";
import ComponentEntity from "#renderer/ComponentEntity";
import ElementEntity from "#renderer/ElementEntity";
import Evaluator from "#renderer/Evaluator";

// `<Component :is="…">`: renders whichever component `is` names, and swaps it when that changes, as in
// Vue. Its other parameters and its children (slot content) go to what it renders, as if that had been
// written in its place. Like an m-if chain, it keeps an empty comment as its anchor and builds each
// target fresh, in a scope of its own.
export default class DynamicEntity extends ArtefactEntity {
  // Whether a parameter is `is="…"` or `:is="…"`.
  private static names(parameter: TemplateParameter): parameter is TemplateAttribute | TemplateBindDirective {
    return parameter.type == "attribute"
      ? parameter.key == "is"
      : !parameter.isCustom && parameter.name == "bind" && parameter.argument == "is";
  }

  // What `is` names, decided the way a tag's kind is (C1): an HTML tag's name is that element
  // ("button"), any other name is a component, looked up locally and then app-wide ("TextField" or
  // "text-field"), and a definition is used as it is. A name nothing is registered under is built as an
  // element, with a warning; null and undefined render nothing.
  private static resolve(value: unknown, scope: RenderScope): Component | string | null {
    if(value == null)
      return null;

    if(typeof value == "string") {
      if(isHTMLTag(value) || isSvgTag(value, scope.svg === true))
        return value;

      const definition = resolveComponent(scope, normaliseTag(value));

      if(!definition)
        console.warn(`[mana] <Component is="${value}">: no component is registered as "${value}"; rendering it as an element.`);

      return definition ?? value;
    }

    if(isComponentDefinition(value))
      return value;

    console.warn(`[mana] <Component :is> needs a component or a name, not ${typeof value}.`);

    return null;
  }

  private readonly anchor;
  private readonly effect;
  private target: Component | string | null;
  private view: Scope | null;

  // The effect only reads `is`, and swaps only when it names something else: the same definition, or a
  // name that resolves to it, rebuilds nothing.
  constructor(node: TemplateArtefact, scope: RenderScope, inherited: readonly InheritedParameters[] = []) {
    super();

    this.anchor = document.createComment("component");
    this.target = null;
    this.view = null;

    const is = node.parameters.find(DynamicEntity.names);
    const usage: ComponentUsage & TagUsage = {
      startTag: node.startTag,
      parameters: node.parameters.filter(parameter => !DynamicEntity.names(parameter)),
      children: node.children,
    };

    if(!is)
      console.warn(`[mana] <Component> at ${node.startTag.start} has no "is", so it renders nothing.`);

    this.effect = new Effect(() => {
      const value = is?.type == "attribute"
        ? is.value
        : is && Evaluator.attempt(is.value.node, scope.environment, is.source.trim());
      const target = DynamicEntity.resolve(value, scope);

      if(target !== this.target)
        untrack(() => this.show(target, usage, scope, inherited));
    });
  }

  // The anchor goes in first, and the target before it, so a later swap knows where to put the next one.
  override mount(parent: ParentNode, anchor: Node | null = null) {
    parent.insertBefore(this.anchor, anchor);
    super.mount(parent, this.anchor);
  }

  override owns(node: Node) {
    return node == this.anchor;
  }

  // Once the target is out, `is` stops being followed, the target's scope goes, and so does the anchor.
  protected override release() {
    this.effect.dispose();
    this.view?.dispose();
    this.view = null;
    this.anchor.remove();
  }

  // Takes the current target out and disposes its scope, which stops everything it created.
  private hide() {
    for(const child of this.children)
      child.unmount();

    this.children = [];
    this.view?.dispose();
    this.view = null;
  }

  // Builds the new target in a scope of its own and puts it before the anchor, if that's mounted.
  private show(target: Component | string | null, usage: ComponentUsage & TagUsage, scope: RenderScope, inherited: readonly InheritedParameters[]) {
    this.hide();
    this.target = target;

    if(target == null)
      return;

    const view = new Scope();
    const parent = this.anchor.parentNode;

    this.view = view;
    this.children = view.run(() => [typeof target == "string"
      ? new ElementEntity(target, scope, usage, inherited)
      : new ComponentEntity(target, scope, { usage, inherited })]);

    if(parent) {
      for(const child of this.children)
        child.mount(parent, this.anchor);
    }

    if(this.anchor.isConnected) {
      for(const child of this.children)
        child.settle();
    }
  }
}
