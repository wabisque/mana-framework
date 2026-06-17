import { Getter } from '#!';
import { ParseParameter } from '#compilation';
import { type Environment } from '#core';
import { Effect } from '#reactivity';
import { stringify } from '#util';
import { proxifyAttributeContext } from '../helpers.ts';
import Renderer from '../Renderer.ts';
import { AttributeProxiedContext } from '../types.ts';
import Document from './Document.ts';
import { EntityOptions, Entity } from './types.ts';

export default class Element extends Document {
  private static readonly _MODELED_TAGS_REGEXP: RegExp = /^(input)$/;

  private readonly _attrs: AttributeProxiedContext;
  private readonly _children: readonly Entity[];
  private readonly _effects: Set<Effect>;
  private readonly _environment: Environment;
  private readonly _parameters: ParseParameter[];
  private readonly _root: globalThis.Element;
  private readonly _tag: string;
  private readonly _target: ParentNode;

  constructor(tag: string, options: EntityOptions) {
    super();

    this._tag = tag;
    this._environment = options.environment;
    this._parameters = options.parameters ?? [];
    this._target = options.target;

    this._root = document.createElement(this._tag);
    this._children = options.children
      ? new Renderer(options.children, {
        environment: this._environment,
        target: this._root,
      }).render()
      : [];

    this._attrs = proxifyAttributeContext(this._attributes);
    this._effects = new Set;
  }

  // model(name: string, model: AttributeModel): void {
  //   name = toCamelCase(name);

  //   if (!Element._MODELED_TAGS_REGEXP.test(this._tag) || name != 'modelValue')
  //     return;

  //   // (this._events['input'] ??= new Set).add(event => model.set((event.target as HTMLInputElement).value));
  // }

  override attr(name: string, value: string | Getter): void {
    return super.attr(name.toLowerCase(), value);
  }

  mount(): void {
    this.boot();

    // for (const effect of this._effects)
    //   effect.engage();

    // for (const type in this._events) {
    //   for (const listener of this._events[type])
    //     this._root.addEventListener(type, listener);
    // }

    for (const child of this._children)
      child.mount();

    this._target.appendChild(this._root);
  }

  unmount(): void {
    // for (const effect of this._effects)
    //   effect.disengage();

    // for (const type in this._events) {
    //   for (const listener of this._events[type])
    //     this._root.removeEventListener(type, listener);
    // }

    for (const child of this._children)
      child.unmount();

    this._root.remove();
  }

  protected boot(): void {
    if (this._booted)
      return;

    for (const parameter of this._parameters)
      this._environment.resolveAttribute(this, parameter.name, parameter.value);

    for (const name in this._attrs)
      this._effects.add(new Effect(() => this._root.setAttribute(name, stringify(this._attrs[name]))));

    this._booted = true;
  }
}
