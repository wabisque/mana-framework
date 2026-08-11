import type { EntityOptions } from '#engine';
import Entity from '#engine/Entity';
import ChainLink from '#engine/ChainLink';
import Comment from '#engine/Comment';
import type Environment from '#engine/Environment';
import { Effect } from '#reactivity';
import type { ParseDirectiveParameter, ParseDocumentNode } from '#rendering';

export default class Chain extends Entity {
  private readonly _effect: Effect;
  private readonly _environment: Environment;
  private readonly _links: (ChainLink | Comment)[];
  private _sealed: boolean;

  get active(): boolean {
    return this.mounted && this._links.every(link => link.active);
  }

  get hooked(): boolean {
    return this._links.length > 0;
  }

  get mounted(): boolean {
    return this.sealed && this._links.every(link => link.mounted);
  }

  get sealed(): boolean {
    return this._sealed;
  }

  constructor(options: Pick<EntityOptions, 'environment' | 'target'>) {
    super(options);

    this._environment = options.environment;
    this._effect = new Effect(() => this._update(), true);
    this._links = [];
    this._sealed = false;
  }

  activate(): void {
    if (!this.mounted)
      throw new Error('Cannot activate unmounted chain.');

    if (this.active)
      return;

    this._effect.activate();
  }

  deactivate(): void {
    if (!this.mounted)
      throw new Error('Cannot deactivate unmounted chain.');

    if (!this.active)
      return;

    this._effect.deactivate();
  }

  hook(node: ParseDocumentNode, parameter: ParseDirectiveParameter): void {
    if (this.sealed)
      throw new Error('Cannot hook sealed chain.');

    if (this.hooked)
      throw new Error('Cannot hook already hooked chain.');

    if (!(parameter.definition.control == 'FLOW' && parameter.name == 'if' && node.parameters.includes(parameter)))
      throw new Error('Cannot hook non-if flow control directive.');

    this._append(node, parameter);
  }

  latch(comment: Comment): void;
  latch(node: ParseDocumentNode, parameter: ParseDirectiveParameter): void;
  latch(commentOrNode: Comment | ParseDocumentNode, parameter?: ParseDirectiveParameter): void {
    if (this.sealed)
      throw new Error('Cannot latch sealed chain.');

    if (!this.hooked)
      throw new Error('Cannot latch unhooked chain.');

    if (commentOrNode instanceof Comment) {
      this._links.push(commentOrNode);

      return;
    }

    if (!(parameter!.definition.control == 'FLOW' && parameter!.name == 'else-if' && commentOrNode.parameters.includes(parameter!)))
      throw new Error('Cannot latch non-else-if flow control directive.');

    this._append(commentOrNode, parameter!);
  }

  mount(): void {
    if (!this.sealed)
      throw new Error('Cannot mount unsealed chain.');

    if (this.mounted)
      throw new Error('Cannot mount already mounted chain.');

    for (const link of this._links)
      link.mount();

    this.activate();
  }

  seal(): void;
  seal(node: ParseDocumentNode, parameter: ParseDirectiveParameter): void;
  seal(node?: ParseDocumentNode, parameter?: ParseDirectiveParameter): void {
    if (this.sealed)
      throw new Error('Cannot seal already sealed chain.');

    if (!this.hooked)
      throw new Error('Cannot seal unhooked chain.');

    if (node && parameter) {
      if (!(parameter.definition.control == 'FLOW' && parameter.name == 'else' && node.parameters.includes(parameter)))
        throw new Error('Cannot seal non-else flow control directive.');

      this._append(node, parameter);
    }

    this._sealed = true;
  }

  unmount(): void {
    if (!this.sealed)
      throw new Error('Cannot unmount unsealed chain.');

    if (!this.mounted)
      throw new Error('Cannot unmount already unmounted chain.');

    this.deactivate();

    for (const link of this._links)
      link.unmount();
  }

  private _append(node: ParseDocumentNode, parameter: ParseDirectiveParameter): void {
    const getter = parameter.value
      ? this._environment.getter(parameter.value!.value)
      : () => true;

    node = {
      ...node,
      parameters: node.parameters.filter(other => other != parameter),
    };

    this._links.push(new ChainLink(parameter.name, node, getter, {
      environment: this._environment,
      target: this._target,
    }));
  }

  private _update(): void {
    if (!this.mounted)
      throw new Error('Cannot update unmounted chain.');

    let evaluated = false;

    for (const link of this._links) {
      if (link instanceof Comment)
        link.activate();
      else if (link.evaluate() && !evaluated) {
        evaluated = true;

        link.activate();
      } else
        link.deactivate();
    }
  }
}
