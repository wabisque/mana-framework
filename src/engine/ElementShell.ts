import type { EntityOptions, EventListener } from '#engine';
import Entity from '#engine/Entity';
import Shell from '#engine/Shell';
import { getAttributeConfiguration } from '#internal/render';
import { Effect } from '#reactivity';
import { Renderer } from '#rendering';

export default class ElementShell extends Shell {
  protected readonly _entities: Entity[];
  protected readonly _root: Element;

  private readonly _abortController: AbortController;
  private readonly _effect: Effect;
  private readonly _tag: string;

  constructor(tag: string, options: EntityOptions) {
    super(options);

    this._tag = tag;
    this._root = document.createElement(this._tag);
    this._entities = new Renderer(options.children, {
      environment: this._environment,
      target: this._root,
    }).execute();

    this._abortController = new AbortController;
    this._effect = new Effect((() => {
      const attributes: Record<string, boolean> = {};
      const events: Record<string, { active: boolean, listener: EventListener }> = {};

      return () => {
        for (const entry of this._attrs) {
          switch (entry.type) {
            case 'ATTRIBUTE':
              if (entry.value == null)
                continue;

              getAttributeConfiguration(entry.name).injector?.(this._root, entry.name, entry.value);

              attributes[entry.name] = true;
              break;
            case 'EVENT':
              if (entry.event in events)
                this._root.removeEventListener(entry.event, events[entry.event].listener);

              this._root.addEventListener(entry.event, entry.listener);

              events[entry.event] ??= {
                active: true,
                listener: entry.listener,
              };
              events[entry.event].active = true;
              events[entry.event].listener = entry.listener;
          }
        }

        for (const key in attributes) {
          if (!attributes[key]) {
            this._root.removeAttribute(key);
            delete attributes[key];
          } else
            attributes[key] = false;
        }

        for (const key in events) {
          if (!events[key].active) {
            this._root.removeEventListener(key, events[key].listener)
            delete events[key];
          } else {
            events[key].active = false;
          }
        }
      };
    })(), true);
  }

  mount(): void {
    this._effect.activate();

    for (const child of this._entities)
      child.mount();

    this._target.appendChild(this._root);
  }

  unmount(): void {
    this._effect.deactivate();

    for (const child of this._entities)
      child.unmount();

    this._root.remove();
  }
}
