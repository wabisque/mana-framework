import { Effect } from '#reactivity';
import type { Entity, EntityOptions, EntityProxiedContext } from './types.ts';

export default class Expression implements Entity {
  private readonly context: EntityProxiedContext;
  private readonly effect: Effect;
  private readonly evaluate: () => unknown;
  private readonly root: Text;

  constructor(value: string, options: Pick<EntityOptions, 'context'>) {
    this.context = options.context;

    this.root = document.createTextNode(value);

    this.evaluate = new Function(`with (this) return () => (${value});`).apply(this.context);
    this.effect = new Effect(() => void (this.root.textContent = this.evaluate() as any));
  }

  mount(parent: ParentNode): void {
    this.effect.engage();
    parent.appendChild(this.root);
  }

  unmount(): void {
    this.effect.disengage();
    this.root.remove();
  }
}
