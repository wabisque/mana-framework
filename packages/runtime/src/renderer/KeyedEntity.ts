import type { ScriptNode, TemplateTag } from "@mana-js/parser";
import { Effect, Scope } from "@mana-js/reactivity";
import { untrack } from "@mana-js/reactivity/internal/tracking";
import type { InheritedParameters, RenderScope, UnmountOptions } from "#renderer";
import Entity from "#renderer/Entity";
import Evaluator from "#renderer/Evaluator";
import Renderer from "#renderer/Renderer";

// A tag with a bound `:key` outside m-for (C19, as in Vue): whenever its key changes, it's built afresh, in
// a scope of its own, so everything inside starts over — a component's state, the pages a <KeepAlive>
// kept, its DOM. `<RouterView :key="organization.id">` drops the last organization's pages. An empty
// comment is the anchor, as for m-if, so the tag keeps its place among its siblings.
export default class KeyedEntity extends Entity {
  private readonly anchor;
  private child: Entity | null;
  private readonly effect;
  private key: { value: unknown } | null;
  private owner: Scope | null;

  // The effect only reads the key; the tag is built untracked, and rebuilt only when the key really
  // changes (Object.is).
  constructor(node: TemplateTag, key: ScriptNode, scope: RenderScope, inherited: readonly InheritedParameters[]) {
    super();

    this.anchor = document.createComment("key");
    this.child = null;
    this.key = null;
    this.owner = null;
    this.effect = new Effect(() => {
      const value = Evaluator.attempt(key, scope.environment, `:key="${key.source}"`);

      if(this.key && Object.is(value, this.key.value))
        return;

      this.key = { value };
      untrack(() => this.build(node, scope, inherited));
    });
  }

  override get entities() {
    return this.child ? [this.child] : [];
  }

  mount(parent: ParentNode, anchor: Node | null = null) {
    parent.insertBefore(this.anchor, anchor);
    this.child?.mount(parent, this.anchor);
  }

  // Its entities come before its anchor, which is its first node when it has none on the page.
  override first() {
    return super.first() ?? this.anchor;
  }

  override owns(node: Node) {
    return node == this.anchor;
  }

  unmount(options: UnmountOptions = {}) {
    this.effect.dispose();
    this.clear(options);

    if(!options.detached)
      this.anchor.remove();
  }

  // Takes the tag out and disposes its scope, which stops everything it created.
  private clear(options: UnmountOptions = {}) {
    this.child?.unmount(options);
    this.owner?.dispose();
    this.child = null;
    this.owner = null;
  }

  // Builds the tag (itself, not keyed again), and puts it in before the anchor if this is already mounted;
  // on a page that's showing, its components are mounted now (R14).
  private build(node: TemplateTag, scope: RenderScope, inherited: readonly InheritedParameters[]) {
    this.clear();

    const owner = new Scope();
    const child = owner.run(() => Renderer.row(node, scope, inherited));
    const parent = this.anchor.parentNode;

    this.owner = owner;
    this.child = child;

    if(parent)
      child.mount(parent, this.anchor);

    if(this.anchor.isConnected)
      child.settle();
  }
}
