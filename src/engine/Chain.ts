import { Getter } from '#!';
import type { ChainLink } from '#engine';
import type Document from '#engine/Document';
import { Effect } from '#reactivity';

export default class Chain {
  private readonly _effect: Effect;
  private _hooked: boolean;
  private readonly _links: ChainLink[];
  private _sealed: boolean;

  get sealed() {
    return this._sealed;
  }

  constructor() {
    this._links = [];
    this._effect = new Effect(() => {
      let done = false;

      for (const link of this._links) {
        const check = !('condition' in link) || !!link.condition();

        if (check && !done) {
          link.document.activate();
          done = true;
        } else
          link.document.deactivate();
      }
    }, true);
    this._hooked = false;
    this._sealed = false;
  }

  hook(document: Document, condition: Getter<any>): void {
    if (this._sealed)
      throw new Error('Chain already sealed.');

    if (this._hooked)
      throw new Error('Chain already hooked.');

    this._links.push({ document, condition });

    this._hooked = true;
  }

  latch(document: Document, condition: Getter<any>): void {
    if (this._sealed)
      throw new Error('Chain already sealed.');

    if (!this._hooked)
      throw new Error('Chain not yet hooked.');

    this._links.push({ document, condition });
  }

  seal(document?: Document): void {
    if (this._sealed)
      throw new Error('Chain already sealed.');

    if (!this._hooked)
      throw new Error('Chain not yet hooked.');

    if (document)
      this._links.push({ document });

    this._sealed = true;
  }

  shackle() {
    if (!this._hooked)
      throw new Error('Chain not yet hooked.');

    if (!this._sealed)
      throw new Error('Chain not yet sealed.');

    if (this._links.every(link => link.document.mounted))
      this._effect.activate();
  }

  shatter() {
    if (!this._hooked)
      throw new Error('Chain not yet hooked.');

    if (!this._sealed)
      throw new Error('Chain not yet sealed.');

    if (!this._links.some(link => link.document.mounted))
      this._effect.deactivate();
  }
}
