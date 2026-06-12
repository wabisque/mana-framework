import type { ParseAttributeMap } from '#compilation';
import Attributer from './Attributer.ts';
import Renderer from './Renderer.ts';
import type { EntityOptions, Entity, EntityProxiedContext, ComponentRegistry, AttributeEventContext } from './types.ts';

export default class Element implements Entity {
  private readonly attributes: ParseAttributeMap;
  private readonly context: EntityProxiedContext;
  private readonly events: AttributeEventContext;
  private readonly children: readonly Entity[];
  private initialized: boolean;
  private readonly tag: string;
  private readonly registry: ComponentRegistry;
  private readonly root: globalThis.Element;

  constructor(tag: string, options: EntityOptions) {
    this.tag = tag;
    this.attributes = options.attributes;
    this.context = options.context;
    this.registry = options.registry;

    this.root = document.createElement(this.tag);
    this.children = options.children
      ? new Renderer(options.children, options).render()
      : [];

    const result = new Attributer({
      attributes: this.attributes,
      context: this.context,
    }).process();

    this.events = result.events;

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

    this.initialized = true;
  }
}
