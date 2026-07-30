import type { EntityOptions } from '#engine';
import Chain from '#engine/Chain';
import Entity from '#engine/Entity';
import type Environment from '#engine/Environment';
import type Shell from '#engine/Shell';
import type { ParseDirectiveParameter, ParseNode, ParseParameter } from '#rendering';

export default abstract class Document extends Entity {
  protected readonly _anchor: Comment;
  protected readonly _chain?: Chain;
  protected readonly _children: ParseNode[];
  protected readonly _environment: Environment;
  protected readonly _parameters: ParseParameter[];
  protected abstract _shells: Shell[];


  get activated() {
    return !document.contains(this._anchor);
  }

  get mounted() {
    return this._shells.some(shell => shell.mounted)
      || (this._target instanceof Comment ? document : this._target).contains(this._anchor);
  }

  constructor(options: EntityOptions) {
    super(options);

    this._chain = options.chain;
    this._children = options.children;
    this._environment = options.environment;
    this._parameters = options.parameters;
    this._anchor = document.createComment('[]');

    {
      const control = this._parameters.find(parameter => parameter.type == 'DIRECTIVE' && parameter.definition.control) as ParseDirectiveParameter | undefined;

      if (control) {
        if (!this._chain)
          throw new Error('No control chain.');

        switch (control.name) {
          case 'if':
            this._chain.hook(this, this._environment.getter(control.value!.value));

            this._anchor.textContent = '[m-if]';
            break;
          case 'else-if':
            this._chain.latch(this, this._environment.getter(control.value!.value));

            this._anchor.textContent = '[m-else-if]';
            break;
          case 'else':
            this._chain.seal(this);

            this._anchor.textContent = '[m-else]';
            break;
        }
      }
    }
  }

  activate(): void {
    if (this.activated || !this.mounted)
      return;

    if (this.activated || !this.mounted)
      return;

    this._shells.forEach(shell => shell.mount());
    this._anchor.remove();
  }

  deactivate(): void {
    if (!this.activated || !this.mounted)
      return;

    this._shells.forEach(shell => shell.unmount());
  }

  mount(): void {
    if (this.mounted)
      throw new Error('Document already mounted.');

    if (this._target instanceof Comment)
      this._target.before(this._anchor);
    else
      this._target.appendChild(this._anchor);

    this.activate();
    this._chain?.shackle();
  }

  unmount(): void {
    if (!this.mounted)
      throw new Error('Document not mounted.');

    this.deactivate();

    if (this._target instanceof Comment)
      this._anchor.replaceWith(this._target);
    else
      this._anchor.remove();

    this._chain?.shatter();
  }
}
