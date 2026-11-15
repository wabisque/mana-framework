import type { TemplateConditional } from "@mana-js/parser";
import { Effect, Scope } from "@mana-js/reactivity";
import { untrack } from "@mana-js/reactivity/internal/tracking";
import type { InheritedParameters, RenderScope, UnmountOptions } from "#renderer";
import Entity from "#renderer/Entity";
import Evaluator from "#renderer/Evaluator";
import Renderer from "#renderer/Renderer";

// An m-if chain: shows the first branch whose test passes (m-else always does), or nothing. An empty
// comment is the anchor: it stays in the DOM, so a hidden branch keeps its place among its siblings.
export default class ConditionalEntity extends Entity {
  private readonly anchor;
  private branch: Scope | null;
  private children: Entity[];
  private readonly effect;
  private index;

  // The effect only reads the tests, up to the one that passes. It switches branches only when a
  // different one passes, so a test whose value changes but stays truthy rebuilds nothing.
  // At a component's root, every branch gets what the component passes on (C10).
  constructor(node: TemplateConditional, scope: RenderScope, inherited: readonly InheritedParameters[] = []) {
    super();

    this.anchor = document.createComment("m-if");
    this.branch = null;
    this.children = [];
    this.index = -1;
    this.effect = new Effect(() => {
      const index = node.branches.findIndex(({ directive }) => directive.value == null
        || Boolean(Evaluator.attempt(directive.value.node, scope.environment, directive.source.trim())));

      if(index != this.index)
        untrack(() => this.show(node, scope, inherited, index));
    });
  }

  override get entities() {
    return this.children;
  }

  mount(parent: ParentNode, anchor: Node | null = null) {
    parent.insertBefore(this.anchor, anchor);

    for(const child of this.children)
      child.mount(parent, this.anchor);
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
    this.hide(options);

    if(!options.detached)
      this.anchor.remove();
  }

  // Takes the current branch out and disposes its scope, which stops everything it created.
  private hide(options: UnmountOptions = {}) {
    for(const child of this.children)
      child.unmount(options);

    this.branch?.dispose();
    this.branch = null;
    this.children = [];
  }

  // A branch is built fresh each time it's shown, in a scope of its own, and goes in before the anchor
  // if the chain is already mounted.
  private show(node: TemplateConditional, scope: RenderScope, inherited: readonly InheritedParameters[], index: number) {
    this.hide();
    this.index = index;

    const shown = node.branches[index];

    if(!shown)
      return;

    const branch = new Scope();
    const parent = this.anchor.parentNode;

    this.branch = branch;
    this.children = branch.run(() => [Renderer.node(shown.tag, scope, inherited)]);

    if(parent) {
      for(const child of this.children)
        child.mount(parent, this.anchor);
    }

    // On a page that's showing, the new branch's components are mounted now (R14).
    if(this.anchor.isConnected) {
      for(const child of this.children)
        child.settle();
    }
  }
}
