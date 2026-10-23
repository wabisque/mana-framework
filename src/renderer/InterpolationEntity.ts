import { toDisplayString } from "#internal/evaluation";
import type { ScriptExtract } from "#parser";
import { Effect } from "#reactivity";
import type { RenderScope } from "#renderer";
import Entity from "#renderer/Entity";
import type Environment from "#renderer/Environment";
import Evaluator from "#renderer/Evaluator";

// `{{ expression }}`: a text node kept in step with the expression's value.
export default class InterpolationEntity extends Entity {
  // The text an expression shows. If evaluating it throws, the error is reported and the text is left
  // empty, so one broken expression doesn't take the page down; what it read before failing is still
  // tracked, so it's tried again when that changes.
  private static display(value: ScriptExtract, environment: Environment) {
    try {
      return toDisplayString(Evaluator.exec(value.node, environment));
    } catch(error) {
      console.error(`[mana] Couldn't show {{ ${value.node.source} }}:`, error);

      return "";
    }
  }

  private readonly effect;
  private readonly root;

  // The effect runs at once, so the text is right before the node is mounted. It's created while the
  // component is being built, so it also belongs to the component's scope.
  constructor(value: ScriptExtract, scope: Pick<RenderScope, "environment">) {
    super();

    this.root = document.createTextNode(`{{ ${value.node.source} }}`);
    this.effect = new Effect(() => {
      this.root.data = InterpolationEntity.display(value, scope.environment);
    });
  }

  mount(parent: ParentNode, anchor: Node | null = null) {
    parent.insertBefore(this.root, anchor);
  }

  // Once taken out, the entity is done: its effect stops at once (an m-if branch is rebuilt, not reused).
  unmount() {
    this.root.remove();
    this.effect.dispose();
  }
}
