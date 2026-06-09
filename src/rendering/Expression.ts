import { Effect } from '#reactivity';
import type { Entity } from './types.ts';

export default class Expression implements Entity {
  private effect: Effect;
  private readonly root: Text;

  constructor(value: string, context: Record<string, unknown>) {
    this.root = document.createTextNode(value);

    const evaluate = new Function(`return () => { with(this) return String(${value}); };`).apply(context);

    this.effect = new Effect(() => void (this.root.textContent = evaluate()));
  }

  mount(parent: ParentNode): void {
    this.effect.engage();

    parent.appendChild(this.root);
  }

  unmount(): void {
    this.effect.disengage();

    this.root.parentElement?.removeChild(this.root);
  }
}
