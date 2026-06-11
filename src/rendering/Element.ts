import Attributer from './Attributer.ts';
import Renderer from './Renderer.ts';
import type { EntityOptions, Entity } from './types.ts';

export default class Element implements Entity {
  private readonly events: Record<string, (...args: any[]) => any>;
  private readonly children: readonly Entity[];
  private initialized: boolean;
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
    this.initialized = false;
  }

  mount(parent: ParentNode): void {
    this.initialize();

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

    this.root.remove();
  }

  private initialize(): void {
    if (this.initialized)
      return;

    const result = new Attributer(this.options.attributes, this.options.context).process();

    for (const type in result.events)
      this.events[type] = result.events[type];

    this.initialized = true;
  }
}
