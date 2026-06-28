import { ParseParameter, Renderer } from '#compile';
import { ElementModelHandler, EntityOptions, EventHandler, PropertyContext } from '#core';
import Entity from '#core/Entity';
import type Environment from '#core/Environment';
import { ATTRIBUTE_CONFIGURATION_MAP, attributeDefaultRenderer, ELEMENT_CONFIGURATION_MAP } from '#internal/document';
import { generateAttributeContext, generateElementModelHandler, generateEventContext } from '#internal/renderer';
import { Effect } from '#react';

export default class Element extends Entity {
  private readonly _attributes: PropertyContext<any>;
  private readonly _children: Entity[];
  private readonly _controller: AbortController;
  private readonly _effect: Effect;
  private readonly _environment: Environment;
  private readonly _events: PropertyContext<EventHandler | EventListener | null>;
  private readonly _listeners: Record<string, EventListener>;
  private readonly _model: ElementModelHandler | null;
  private readonly _parameters: ParseParameter[];
  private readonly _root: HTMLElement;
  private readonly _tag: string;

  constructor(tag: string, options: EntityOptions) {
    super(options);

    this._tag = tag;
    this._environment = options.environment;
    this._parameters = options.parameters ?? [];

    this._root = document.createElement(tag);
    this._attributes = generateAttributeContext(this._parameters, this._environment);
    this._events = generateEventContext(this._parameters, this._environment);
    this._model = ELEMENT_CONFIGURATION_MAP[this._tag]?.model
      ? generateElementModelHandler(this._parameters, this._environment)
      : null;
    this._children = options.children?.length
      ? new Renderer(options.children, { ...options, target: this._root }).render()
      : [];

    this._controller = new AbortController;
    this._listeners = {};

    this._effect = new Effect(() => {
      const attributeNames = this._root.getAttributeNames();
      const eventNames: string[] = [];

      for (const entry of this._attributes) {
        if (entry.value == null)
          continue;

        if (ATTRIBUTE_CONFIGURATION_MAP[entry.name]?.render)
          ATTRIBUTE_CONFIGURATION_MAP[entry.name].render!(this._root, entry.value);
        else
          attributeDefaultRenderer(this._root, entry.name, entry.value);

        const index = attributeNames.indexOf(entry.name);

        if (index >= 0)
          attributeNames.splice(index, 1);
      }

      for (const entry of this._events) {
        if (entry.value == null)
          continue;

        eventNames.push(entry.name);

        const listener = typeof entry.value == 'function' ? entry.value : entry.value.listener;
        const options = typeof entry.value == 'function' ? undefined : entry.value.modifiers;

        if (listener != this._listeners[entry.name]) {
          if (entry.name in this._listeners)
            this._root.removeEventListener(entry.name, this._listeners[entry.name]);

          this._root.addEventListener(entry.name, listener, {
            ...options,
            signal: this._controller.signal,
          });
          this._listeners[entry.name] = listener;
        }
      }

      if (this._model) {
        const config = ELEMENT_CONFIGURATION_MAP[this._tag]!.model;
        const { attribute, event } = typeof config === 'function' ? config(this._attributes.type) : config!;


        if (attribute != this._model.attribute) {
          if (this._model.listener)
            this._root.removeEventListener(this._model.event!, this._model.listener);

          this._model.listener = () => this._model!.set((this._root as any)[attribute]);
          this._root.addEventListener(event, this._model.listener, { signal: this._controller.signal });
        } else if (event != this._model.event) {
          this._root.removeEventListener(this._model.event!, this._model!.listener!);
          this._root.addEventListener(event, this._model.listener!, { signal: this._controller.signal });
        }

        const value = this._model.get();

        if ((this._root as any)[attribute] !== value)
          (this._root as any)[attribute] = value;

        this._model.attribute = attribute;
        this._model.event = event;

        const index = attributeNames.indexOf(attribute);

        if (index >= 0)
          attributeNames.splice(index, 1);
      }

      attributeNames.forEach(name => this._root.removeAttribute(name));

      Object.keys(this._listeners)
        .filter(name => !eventNames.includes(name))
        .forEach(name => {
          this._root.removeEventListener(name, this._listeners[name]);
          delete this._listeners[name];
        });
    }, true);
  }

  mount(): void {
    this._effect.engage();

    // for (const type in this._events) {
    //   this._root.addEventListener(type, this._events[type].listener, {
    //     ...this._events[type].modifiers,
    //     signal: this._controller.signal,
    //   });
    // }

    for (const child of this._children)
      child.mount();

    this._target.appendChild(this._root);
  }

  unmount(): void {
    this._effect.disengage();
    this._controller.abort();

    for (const child of this._children)
      child.unmount();

    this._root.remove();
  }
}
