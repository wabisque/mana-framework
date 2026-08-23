import type { Aspects, ModelPropertyEntry } from '#engine';
import type { ElementTracker, EntityOptions } from '#entity';
import Document from '#entity/Document';
import type Entity from '#entity/Entity';
import { generateDocumentAspects } from '#internal/document';
import { getAttributeConfiguration, getElementConfiguration } from '#internal/render';
import { Effect } from '#reactivity';
import { Renderer, type ParseNode } from '#rendering';

export default class Element extends Document {
  private _abortController: AbortController | null;
  private readonly _aspects: Aspects;
  private readonly _childParseNodes: ParseNode[];
  private readonly _effect: Effect;
  private readonly _children: Entity[];
  private readonly _root: HTMLElement;
  private readonly _tag: string;
  private readonly _tracker: ElementTracker;

  constructor(tag: string, options: EntityOptions) {
    super(options);

    this._tag = tag;
    this._childParseNodes = options.childParseNodes;
    this._aspects = generateDocumentAspects(this._parseParameters, this._environment);
    this._effect = new Effect(() => this._update(), true);
    this._tracker = { attributes: {}, events: {}, model: false };
    this._root = document.createElement(this._tag);
    this._children = new Renderer(this._childParseNodes, { environment: this._environment, target: this._root }).execute();
    this._abortController = null;
  }

  activate(): void {
    if (!this.isMounted)
      throw new Error('Cannot activate unmounted element.');

    if (this.isActive)
      return;

    this._isActive = true;
    this._abortController = new AbortController;

    this._effect.activate();

    for (const child of this._children)
      child.activate();

    if (this._target instanceof globalThis.Comment)
      this._target.before(this._root!);
    else
      this._target.appendChild(this._root!);
  }

  deactivate(): void {
    if (!this.isMounted)
      throw new Error('Cannot deactivate unmounted element.');

    if (!this.isActive)
      return;

    this._effect.deactivate();
    this._abortController!.abort();

    for (const child of this._children)
      child.deactivate();

    for (const attribute of this._root.getAttributeNames())
      this._root.removeAttribute(attribute);

    if (this._target instanceof globalThis.Comment)
      this._root!.replaceWith(this._target);
    else
      this._root!.remove();

    for (const key in this._tracker.attributes)
      delete this._tracker.attributes[key];

    for (const key in this._tracker.events)
      delete this._tracker.events[key];

    this._tracker.model = false;

    this._isActive = false;
    this._abortController = null;
  }

  mount(): void {
    if (this.isMounted)
      throw new Error('Cannot mount already mounted element.');

    this._isMounted = true;

    for (const child of this._children)
      child.mount();
  }

  unmount(): void {
    if (!this.isMounted)
      throw new Error('Cannot unmount already unmounted element.');

    this.deactivate();

    for (const child of this._children)
      child.unmount();

    this._isMounted = false;
  }

  private _update() {
    if (!this.isMounted)
      throw new Error('Cannot update unmounted element.');

    let modelEntry: ModelPropertyEntry | null = null;

    for (const entry of this._aspects) {
      switch (entry.type) {
        case 'ATTRIBUTE':
        case 'MODEL':
          if (entry.type == 'MODEL' && entry.name == null)
            modelEntry = entry;

          if (entry.name == null || entry.value == null)
            continue;

          if (!(entry.name in this._tracker.attributes) || this._tracker.attributes[entry.name].value !== entry.value)
            getAttributeConfiguration(entry.name).injector?.(this._root!, entry.name, entry.value);

          this._tracker.attributes[entry.name] ??= { active: true, value: entry.value };
          this._tracker.attributes[entry.name].active = true;
          this._tracker.attributes[entry.name].value = entry.value;
          break;
        case 'EVENT':
          if (!(entry.event in this._tracker.events) || this._tracker.events[entry.event].listener != entry.listener) {
            if (entry.event in this._tracker.events)
              this._root!.removeEventListener(entry.event, this._tracker.events[entry.event].listener);

            this._root!.addEventListener(entry.event, entry.listener, {
              ...entry.modifiers,
              signal: this._abortController?.signal,
            });
          }

          this._tracker.events[entry.event] ??= { active: true, listener: entry.listener };
          this._tracker.events[entry.event].active = true;
          this._tracker.events[entry.event].listener = entry.listener;
          break;
      }
    }

    for (const key in this._tracker.attributes) {
      if (!this._tracker.attributes[key].active) {
        this._root!.removeAttribute(key);
        delete this._tracker.attributes[key];
      } else
        this._tracker.attributes[key].active = false;
    }

    for (const key in this._tracker.events) {
      if (!this._tracker.events[key].active) {
        this._root!.removeEventListener(key, this._tracker.events[key].listener);
        delete this._tracker.events[key];
      } else
        this._tracker.events[key].active = false;
    }

    if (modelEntry) {
      const elementConfig = getElementConfiguration(this._tag);

      if (!elementConfig.model)
        throw new Error('Model directive is not allowed.');

      if (!this._tracker.model) {
        const listener: EventListener = event => elementConfig.model!.action(
          event,
          this._root,
          modelEntry.setter,
          modelEntry.modifiers
        );
        const options: AddEventListenerOptions = { signal: this._abortController?.signal };

        this._root.addEventListener('change', listener, options);
        this._root.addEventListener('input', listener, options);
      }

      elementConfig.model.effect(this._root, modelEntry.value, this._aspects);

      this._tracker.model = true;
    }
  }
}
