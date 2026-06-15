import { type Environment } from '#core';
import { Effect } from '#reactivity';
import { Entity, EntityOptions } from './types.ts';

export default class Expression implements Entity {
  private readonly effect: Effect;
  private readonly environment: Environment;
  private readonly evaluate: () => any;
  private readonly root: Text;
  private readonly target: ParentNode;

  constructor(value: string, options: Pick<EntityOptions, 'environment' | 'target'>) {
    this.environment = options.environment;
    this.target = options.target;

    this.root = document.createTextNode(value);

    this.evaluate = new Function(`with (this) return () => (${value});`).apply(this.environment.context);
    this.effect = new Effect(() => this.root.textContent = this.evaluate());
  }

  mount(): void {
    this.effect.engage();
    this.target.appendChild(this.root);
  }

  unmount(): void {
    this.effect.disengage();
    this.root.remove();
  }
}
