import type { EntityOptions, EventListener } from '#engine';
import Entity from '#engine/Entity';
import Shell from '#engine/Shell';
import { getAttributeConfiguration } from '#internal/render';
import { Effect } from '#reactivity';
import { Renderer } from '#rendering';

export default class ElementShell extends Shell {
  private _abortController: AbortController | null;
  private _effect: Effect | null;
  private _root: Element | null;
  private readonly _tag: string;

  get activated(): boolean {
    return !!this._root?.parentNode;
  }

  constructor(tag: string, options: Pick<EntityOptions, 'children' | 'environment' | 'parameters' | 'target'>) {
    super(options);

    this._tag = tag;
    this._effect = null;
    this._root = null;
    this._abortController = null;
  }

  activate(): void {
    if (this.activated)
      return;

    if (!this._root) {
      this._root = document.createElement(this._tag);
      this._entities.push(
        ...new Renderer(this._children, {
          environment: this._environment,
          target: this._root,
        }).execute(),
      );
      this._effect = new Effect((() => {
        const attributes: Record<string, boolean> = {};
        const events: Record<string, { active: boolean, listener: EventListener }> = {};

        return () => {
          for (const entry of this._attrs) {
            switch (entry.type) {
              case 'ATTRIBUTE':
                if (entry.value == null)
                  continue;

                getAttributeConfiguration(entry.name).injector?.(this._root!, entry.name, entry.value);

                attributes[entry.name] = true;
                break;
              case 'EVENT':
                if (entry.event in events)
                  this._root!.removeEventListener(entry.event, events[entry.event].listener);

                this._root!.addEventListener(entry.event, entry.listener, {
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
              this._root!.removeAttribute(key);
              delete attributes[key];
            } else
              attributes[key] = false;
          }

          for (const key in events) {
            if (!events[key].active) {
              this._root!.removeEventListener(key, events[key].listener)
              delete events[key];
            } else {
              events[key].active = false;
            }
          }
        };
      })(), true);
    }

    this._abortController = new AbortController;

    for (const entity of this._entities)
      entity.mount();

    if (this._target instanceof Comment)
      this._target.before(this._root);
    else
      this._target.appendChild(this._root);

    this._effect!.activate();
  }

  deactivate(): void {
    if (!this.activated)
      return;

    this._abortController!.abort();
    this._effect!.deactivate();

    this._abortController = null;

    for (const child of this._entities)
      child.unmount();

    if (this._target instanceof Comment)
      this._root!.replaceWith(this._target);
    else
      this._root!.remove();
  }
}
