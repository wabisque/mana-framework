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
  private _isHooked: boolean;
  private readonly _isPersistent: boolean;
  private _isSealed: boolean;
  private readonly _links: (ChainLink | Comment)[];

  get isHooked(): boolean {
    return this._isHooked;
  }

  get isSealed(): boolean {
    return this._isSealed;
  }

  constructor(options: Pick<EntityOptions, 'environment' | 'isPersistent' | 'target'>) {
    super(options);

    this._environment = options.environment;
    this._isPersistent = options.isPersistent ?? false;
    this._effect = new Effect(() => this._update(), true);
    this._links = [];
    this._isHooked = false;
    this._isSealed = false;
  }

  activate(): void {
    if (!this.isMounted)
      throw new Error('Cannot activate unmounted chain.');

    if (this.isActive)
      return;

    this._isActive = true;

    this._effect.activate();
  }

  deactivate(): void {
    if (!this.isMounted)
      throw new Error('Cannot deactivate unmounted chain.');

    if (!this.isActive)
      return;

    this._effect.deactivate();

    this._isActive = false;
  }

  hook(parseNode: ParseDocumentNode, controlParameter: ParseDirectiveParameter): void {
    if (this.isSealed)
      throw new Error('Cannot hook sealed chain.');

    if (this.isHooked)
      throw new Error('Cannot hook already hooked chain.');

    if (!(controlParameter.definition.control == 'SELECTION' && controlParameter.name == 'if' && parseNode.parameters.includes(controlParameter)))
      throw new Error('Cannot hook non-if flow control directive.');

    this._isHooked = true;

    this._append(parseNode, controlParameter);
  }

  latch(comment: Comment): void;
  latch(parseNode: ParseDocumentNode, controlParameter: ParseDirectiveParameter): void;
  latch(commentOrParseNode: Comment | ParseDocumentNode, controlParameter?: ParseDirectiveParameter): void {
    if (this.isSealed)
      throw new Error('Cannot latch sealed chain.');

    if (!this.isHooked)
      throw new Error('Cannot latch unhooked chain.');

    if (commentOrParseNode instanceof Comment)
      return void this._links.push(commentOrParseNode);

    if (!(controlParameter!.definition.control == 'SELECTION' && controlParameter!.name == 'else-if' && commentOrParseNode.parameters.includes(controlParameter!)))
      throw new Error('Cannot latch non-else-if flow control directive.');

    this._append(commentOrParseNode, controlParameter!);
  }

  mount(): void {
    if (!this.isSealed)
      throw new Error('Cannot mount unsealed chain.');

    if (this.isMounted)
      throw new Error('Cannot mount already mounted chain.');

    this._isMounted = true;

    for (const link of this._links)
      link.mount();
  }

  seal(): void;
  seal(parseNode: ParseDocumentNode, controlParameter: ParseDirectiveParameter): void;
  seal(parseNode?: ParseDocumentNode, controlParameter?: ParseDirectiveParameter): void {
    if (this.isSealed)
      throw new Error('Cannot seal already sealed chain.');

    if (!this.isHooked)
      throw new Error('Cannot seal unhooked chain.');

    if (parseNode && controlParameter) {
      if (!(controlParameter.definition.control == 'SELECTION' && controlParameter.name == 'else' && parseNode.parameters.includes(controlParameter)))
        throw new Error('Cannot seal non-else flow control directive.');

      this._append(parseNode, controlParameter);
    }

    this._isSealed = true;
  }

  unmount(): void {
    if (!this.isSealed)
      throw new Error('Cannot unmount unsealed chain.');

    if (!this.isMounted)
      throw new Error('Cannot unmount already unmounted chain.');

    this.deactivate();

    for (const link of this._links)
      link.unmount();

    this._isMounted = false;
  }

  private _append(parseNode: ParseDocumentNode, controlParameter: ParseDirectiveParameter): void {
    parseNode = {
      ...parseNode,
      parameters: parseNode.parameters.filter(other => other != controlParameter),
    };

    this._links.push(new ChainLink(
      parseNode,
      controlParameter,
      {
        environment: this._environment,
        isPersistent: this._isPersistent,
        target: this._target,
      }
    ));
  }

  private _update(): void {
    if (!this.isMounted)
      throw new Error('Cannot update unmounted chain.');

    let evaluated = false;

    for (const link of this._links) {
      if (link instanceof Comment)
        link.activate();
      else if (!evaluated && link.evaluate()) {
        evaluated = true;

        link.activate();
      } else
        link.deactivate();
    }
  }
}
