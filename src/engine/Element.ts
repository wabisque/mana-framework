import type { ElementTracker, EntityOptions } from '#engine';
import Document from '#engine/Document';
import type Entity from '#engine/Entity';
import { getAttributeConfiguration } from '#internal/render';
import { Effect } from '#reactivity';
import { Renderer, type ParseNode, type ParseParameter } from '#rendering';

export default class Element extends Document {
  private _aborter: AbortController | null;
  private readonly _children: ParseNode[];
  private readonly _effect: Effect;
  private readonly _entities: Entity[];
  private _root: HTMLElement | null;
  private readonly _tag: string;
  private readonly _tracker: ElementTracker;

  get active(): boolean {
    return this.mounted && !!this._root!.parentNode;
  }

  get mounted(): boolean {
    return !!this._root;
  }

  constructor(tag: string, options: EntityOptions) {
    super(options);

    this._tag = tag;
    this._children = options.children;
    this._effect = new Effect(() => this._update(), true);
    this._entities = [];
    this._tracker = {
      attributes: {},
      events: {},
    };
    this._aborter = null;
    this._root = null;
  }

  activate(): void {
    if (!this.mounted)
      throw new Error('Cannot activate unmounted element.');

    if (this.active)
      return;

    this._aborter = new AbortController;

    this._effect.activate();

    for (const entity of this._entities)
      entity.activate();

    if (this._target instanceof globalThis.Comment)
      this._target.before(this._root!);
    else
      this._target.appendChild(this._root!);
  }

  deactivate(): void {
    if (!this.mounted)
      throw new Error('Cannot deactivate unmounted element.');

    if (!this.active)
      return;

    this._effect.deactivate();
    this._aborter!.abort();

    for (const entity of this._entities)
      entity.deactivate();

    if (this._target instanceof globalThis.Comment)
      this._root!.replaceWith(this._target);
    else
      this._root!.remove();

    this._aborter = null;
  }

  mount(): void {
    if (this.mounted)
      throw new Error('Cannot mount already mounted element.');

    this._root = document.createElement(this._tag);

    const entities = new Renderer(this._children, {
      environment: this._environment,
      target: this._root,
    }).execute();

    for (const entity of entities) {
      this._entities.push(entity);
      entity.mount();
    }

    this.activate();
  }

  unmount(): void {
    if (!this.mounted)
      throw new Error('Cannot unmount already unmounted element.');

    this.deactivate();

    let entity: Entity | undefined;

    while (entity = this._entities.shift())
      entity.unmount();

    for (const key in this._tracker.attributes)
      delete this._tracker.attributes[key];

    for (const key in this._tracker.events)
      delete this._tracker.events[key];

    this._root = null;
  }

  private _update() {
    if (!this.mounted)
      throw new Error('Cannot update unmounted element.');

    for (const entry of this._attrs) {
      switch (entry.type) {
        case 'ATTRIBUTE':
          if (entry.value == null)
            continue;

          getAttributeConfiguration(entry.name).injector?.(this._root!, entry.name, entry.value);

          this._tracker.attributes[entry.name] = true;
          break;
        case 'EVENT':
          if (entry.event in this._tracker.events)
            this._root!.removeEventListener(entry.event, this._tracker.events[entry.event].listener);

          this._root!.addEventListener(entry.event, entry.listener, {
            ...entry.modifiers,
            signal: this._aborter?.signal,
          });

          this._tracker.events[entry.event] ??= {
            active: true,
            listener: entry.listener,
          };
          this._tracker.events[entry.event].active = true;
          this._tracker.events[entry.event].listener = entry.listener;
      }
    }

    for (const key in this._tracker.attributes) {
      if (!this._tracker.attributes[key]) {
        this._root!.removeAttribute(key);
        delete this._tracker.attributes[key];
      } else
        this._tracker.attributes[key] = false;
    }

    for (const key in this._tracker.events) {
      if (!this._tracker.events[key].active) {
        this._root!.removeEventListener(key, this._tracker.events[key].listener)
        delete this._tracker.events[key];
      } else {
        this._tracker.events[key].active = false;
      }
    }
  }
}
