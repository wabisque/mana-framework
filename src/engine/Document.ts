import type { EntityOptions } from '#engine';
import Entity from '#engine/Entity';
import type Environment from '#engine/Environment';
import type Shell from '#engine/Shell';
import type { ParseNode, ParseParameter } from '#rendering';

export default abstract class Document extends Entity {
  protected readonly _children: ParseNode[];
  protected readonly _environment: Environment;
  protected readonly _parameters: ParseParameter[];
  protected abstract _shell: Shell;

  constructor(options: EntityOptions) {
    super(options);

    this._children = options.children;
    this._environment = options.environment;
    this._parameters = options.parameters;
  }

  mount(): void {
    this._shell.mount();
  }

  unmount(): void {
    this._shell.unmount();
  }
}
