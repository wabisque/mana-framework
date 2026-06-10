import { Effect } from '#reactivity';
import Renderer from './Renderer.ts';
import type { EntityOptions, Entity } from './types.ts';

export default class Element implements Entity {
  private readonly events: Record<string, (...args: any[]) => any>;
  private readonly children: readonly Entity[];
  private readonly options: EntityOptions;
  private readonly tag: string;
  private readonly root: globalThis.Element;

  constructor(tag: string, options: EntityOptions) {
    this.tag = tag;
    this.options = options;

    this.root = document.createElement(this.tag);
    this.children = this.options.children
      ? new Renderer(this.options.children, this.options.context).render()
      : [];

    this.events = {};

    this.create();
  }

  mount(parent: ParentNode): void {
    for (const type in this.events)
      this.root.addEventListener(type, this.events[type]);

    for (const child of this.children)
      child.mount(this.root);

    parent.appendChild(this.root);
  }

  unmount(): void {
    for (const type in this.events)
      this.root.removeEventListener(type, this.events[type]);

    for (const child of this.children)
      child.unmount();

    this.root.parentElement?.removeChild(this.root);
  }

  private create(): void {
    for (const name in this.options.attributes) {
      const value = this.options.attributes[name];

      if (name.startsWith('v-on:')) {
        const [type] = name
          .replace('v-on:', '')
          .split('.');

        if (type) {
          const listener = new Function(`with (this) return function($event) { ${value} };`).apply(this.options.context);

          this.events[type] = listener;
        }
      }
    }
  }
}
