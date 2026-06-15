import { ParseAttributeMap } from '#compilation';
import { type Environment } from '#core';
import { Effect } from '#reactivity';
import { stringify } from '#util';
import Renderer from '../Renderer.ts';
import Document from './Document.ts';
import { EntityOptions, Entity } from './types.ts';

export default class Element extends Document {
  private readonly attributes: ParseAttributeMap;
  private readonly children: readonly Entity[];
  private readonly environment: Environment;
  private readonly root: globalThis.Element;
  private readonly tag: string;
  private readonly target: ParentNode;


  constructor(tag: string, options: EntityOptions) {
    super();

    this.tag = tag;
    this.attributes = options.attributes;
    this.environment = options.environment;
    this.target = options.target;

    this.root = document.createElement(this.tag);
    this.children = options.children
      ? new Renderer(options.children, {
        environment: this.environment,
        target: this.root,
      }).render()
      : [];
  }

  mount(): void {
    this.init();

    for (const effect of this.effects)
      effect.engage();

    for (const type in this.events)
      this.root.addEventListener(type, this.events[type]);

    for (const child of this.children)
      child.mount();

    this.target.appendChild(this.root);
  }

  unmount(): void {
    for (const effect of this.effects)
      effect.disengage();

    for (const type in this.events)
      this.root.removeEventListener(type, this.events[type]);

    for (const child of this.children)
      child.unmount();

    this.root.remove();
  }

  private init(): void {
    if (this.initialized)
      return;

    for (const key in this.attributes)
      this.environment.resolveAttribute(this, key, this.attributes[key]);

    for (const key in this.attrs)
      this.effect(() => this.root.setAttribute(key, stringify(this.attrs[key])));

    this.initialized = true;
  }
}
