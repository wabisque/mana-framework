import type { TemplateArtefact } from "@mana-js/parser";
import { Effect, Scope } from "@mana-js/reactivity";
import { untrack } from "@mana-js/reactivity/internal/tracking";
import { DEVELOPMENT } from "@mana-js/shared/mode";
import type { Component } from "#core";
import { findAttributeParameter, isAttributeParameter } from "#internal/attribute";
import { resolveDynamicTarget } from "#internal/component";
import { provide } from "#internal/injection";
import type {
  ComponentUsage,
  DynamicEntityOptions,
  InheritedParameters,
  KeepAliveKeptTree,
  RenderScope,
  TagUsage,
  UnmountOptions,
} from "#renderer";
import ArtefactEntity from "#renderer/ArtefactEntity";
import ComponentEntity from "#renderer/ComponentEntity";
import ElementEntity from "#renderer/ElementEntity";
import Evaluator from "#renderer/Evaluator";
import KeepAliveCache from "#renderer/KeepAliveCache";

// `<Component :is="…">`: renders whichever component `is` names, and swaps it when that changes, as in
// Vue. Its other parameters and its children (slot content) go to what it renders, as if that had been
// written in its place. Like an m-if chain, it keeps an empty comment as its anchor and builds each
// target fresh, in a scope of its own.
// Directly inside a <KeepAlive> (C14), it's given the <KeepAlive>'s cache: a component it leaves that the
// <KeepAlive> keeps is put away, DOM and state, and shown again as it was when `is` names it again.
export default class DynamicEntity extends ArtefactEntity implements KeepAliveKeptTree {

  // Whether the kept target showing has heard it's shown (onActivated()), so it hears it once per showing.
  private activated;
  private readonly anchor;
  private readonly cache: KeepAliveCache | null;
  private readonly effect;
  private target: Component | string | null;
  private view: Scope | null;

  // The effect only reads `is`, and swaps only when it names something else: the same definition, or a
  // name that resolves to it, rebuilds nothing.
  constructor(node: TemplateArtefact, scope: RenderScope, options: DynamicEntityOptions = {}) {
    super();

    const { cache = null, inherited = [] } = options;

    this.activated = false;
    this.anchor = document.createComment("component");
    this.cache = cache;
    this.target = null;

    this.view = null;

    const is = findAttributeParameter(node, "is");
    const usage: ComponentUsage & TagUsage = {
      startTag: node.startTag,
      parameters: node.parameters.filter(parameter => !isAttributeParameter(parameter, "is")),
      children: node.children,
    };

    if(DEVELOPMENT && !is)
      console.warn(`[mana] <Component> at ${node.startTag.start} has no "is", so it renders nothing.`);

    this.effect = new Effect(() => {
      const value = is?.type == "attribute"
        ? is.value
        : is && Evaluator.attempt(is.value.node, scope.environment, is.source.trim());
      const target = resolveDynamicTarget(value, scope);

      if(target !== this.target)
        untrack(() => this.show(target, usage, scope, inherited));
    });
  }

  // Whether a target this entity keeps is showing (KeepAliveKeptTree).
  get active() {
    return this.activated;
  }

  // The anchor goes in first, and the target before it, so a later swap knows where to put the next one.
  override mount(parent: ParentNode, anchor: Node | null = null) {
    parent.insertBefore(this.anchor, anchor);
    super.mount(parent, this.anchor);
  }

  // Its entities come before its anchor, which is its first node when it has none on the page.
  override first() {
    return super.first() ?? this.anchor;
  }

  override owns(node: Node) {
    return node == this.anchor;
  }

  // Mounted hooks first (super), then, for a kept target, onActivated(): also when the target was built
  // before the page was (the app's first page).
  override settle() {
    super.settle();

    if(this.kept())
      this.activate();
  }

  // A kept target that goes while showing hears it's put away first (onDeactivated()).
  override unmount(options: UnmountOptions = {}) {
    if(this.kept())
      this.deactivate();

    super.unmount(options);
  }

  // Once the target is out, `is` stops being followed, the target's scope goes, and so does the anchor;
  // the <KeepAlive>'s cache drops what it kept.
  protected override release(options: UnmountOptions) {
    this.effect.dispose();
    this.view?.dispose();
    this.view = null;

    if(!options.detached)
      this.anchor.remove();

    this.cache?.clear();
  }

  // Takes the current target out. One the <KeepAlive> keeps is put away (out of the document, its scope
  // alive) and hears it (onDeactivated()); any other is unmounted and its scope disposed, which stops
  // everything it created.
  private hide() {
    const { cache, target, view } = this;

    if(cache && view && target != null && typeof target != "string" && cache.keeps(target)) {
      const storage = document.createDocumentFragment();

      for(const child of this.children)
        child.mount(storage);

      this.deactivate();
      cache.keep(target, { children: this.children, view });
    } else {
      for(const child of this.children)
        child.unmount();

      view?.dispose();
    }

    this.activated = false;
    this.children = [];
    this.view = null;
  }

  // A kept target hears it's shown, or put away, once each time (a <KeepAlive> further out showing or
  // putting away the page this one is in reaches it the same way). Any other target simply hears what the
  // page it's in hears.
  override activate() {
    if(!this.kept())
      return super.activate();

    if(!this.activated) {
      this.activated = true;
      super.activate();
    }
  }

  override deactivate() {
    if(!this.kept() && !this.activated)
      return super.deactivate();

    if(this.activated) {
      this.activated = false;
      super.deactivate();
    }
  }

  // Whether the target showing is one the <KeepAlive> keeps.
  private kept() {
    const { cache, target } = this;

    return cache != null && target != null && typeof target != "string" && cache.keeps(target);
  }

  // Builds the new target in a scope of its own and puts it before the anchor, if that's mounted; or, for
  // one the <KeepAlive> kept, puts it back as it was. Either way, a kept target hears it's shown
  // (onActivated()) once it's in the page. What's inside learns which entity keeps it (KeepAliveKeptTree),
  // so a component built later, while the target shows, hears it's shown too.
  private show(target: Component | string | null, usage: ComponentUsage & TagUsage, scope: RenderScope, inherited: readonly InheritedParameters[]) {
    // Taken from the cache before the current target is put away, so putting it away can't drop it.
    const kept = target != null && typeof target != "string" ? this.cache?.take(target) ?? null : null;

    this.hide();
    this.target = target;

    if(target == null)
      return;

    const parent = this.anchor.parentNode;

    if(kept) {
      this.view = kept.view;
      this.children = kept.children;
    } else {
      const view = new Scope();

      this.view = view;
      this.children = view.run(() => {
        if(this.kept())
          provide(KeepAliveCache.tree, this);

        return [typeof target == "string"
          ? new ElementEntity(target, scope, usage, inherited)
          : new ComponentEntity(target, scope, { usage, inherited })];
      });
    }

    if(parent) {
      for(const child of this.children)
        child.mount(parent, this.anchor);
    }

    if(this.anchor.isConnected)
      this.settle();
  }
}
