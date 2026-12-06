import type { ScriptExtract } from "@mana-js/parser";
import { Effect } from "@mana-js/reactivity";
import { toDisplayString } from "#internal/evaluation";
import type { RenderScope, UnmountOptions } from "#renderer";
import Entity from "#renderer/Entity";
import Evaluator from "#renderer/Evaluator";

// `{{ expression }}`: a text node kept in step with the expression's value.
export default class InterpolationEntity extends Entity {
  private readonly effect;
  private readonly root;

  // The effect runs at once, so the text is right before the node is mounted. It's created while the
  // component is being built, so it also belongs to the component's scope.
  constructor(value: ScriptExtract, scope: Pick<RenderScope, "environment">) {
    super();

    this.root = document.createTextNode(`{{ ${value.node.source} }}`);
    this.effect = new Effect(() => {
      this.root.data = toDisplayString(Evaluator.attempt(value.node, scope.environment, `{{ ${value.node.source} }}`));
    });
  }

  mount(parent: ParentNode, anchor: Node | null = null) {
    parent.insertBefore(this.root, anchor);
  }

  // Once taken out, the entity is done: its effect stops at once (an m-if branch is rebuilt, not reused).
  override first() {
    return this.root;
  }

  override owns(node: Node) {
    return node == this.root;
  }

  unmount(options: UnmountOptions = {}) {
    if(!options.detached)
      this.root.remove();

    this.effect.dispose();
  }
}
