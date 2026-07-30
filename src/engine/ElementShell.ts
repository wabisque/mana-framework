import type { EntityOptions, EventListener } from '#engine';
import Entity from '#engine/Entity';
import Shell from '#engine/Shell';
import { getAttributeConfiguration } from '#internal/render';
import { Effect } from '#reactivity';
import { Renderer } from '#rendering';

export default class ElementShell extends Shell {
  protected readonly _entities: Entity[];
  protected readonly _root: Element;

  private _abortController: AbortController | null;
  private readonly _effect: Effect;
  private readonly _tag: string;

  get mounted(): boolean {
    return (this._target instanceof Comment ? document : this._target).contains(this._root);
  }

  constructor(tag: string, options: Pick<EntityOptions, 'children' | 'environment' | 'parameters' | 'target'>) {
    super(options);

    this._tag = tag;
    this._root = document.createElement(this._tag);
    this._entities = new Renderer(options.children, {
      environment: this._environment,
      target: this._root,
    }).execute();

    this._abortController = null;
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

              this._root.addEventListener(entry.event, entry.listener, {
                ...entry.modifiers,
                signal: this._abortController?.signal,
              });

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
    this._abortController = new AbortController;

    if (this._target instanceof Comment)
      this._target.before(this._root);
    else
      this._target.appendChild(this._root);

    for (const entity of this._entities)
      entity.mount();

    this._effect.activate();
  }

  unmount(): void {
    this._abortController?.abort();
    this._abortController = null;
    this._effect.deactivate();

    for (const child of this._entities)
      child.unmount();

    if (this._target instanceof Comment)
      this._root.replaceWith(this._target);
    else
      this._root.remove();
  }
}
