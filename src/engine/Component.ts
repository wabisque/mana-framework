import type { ComponentDefinition, EntityOptions } from '#engine';
import Document from '#engine/Document';
import ComponentShell from '#engine/ComponentShell';

export default class Component extends Document {
  protected _shells: ComponentShell[];

  private readonly _definition: ComponentDefinition;

  constructor(definition: ComponentDefinition, options: EntityOptions) {
    super(options);

    this._definition = definition;

    this._shells = [
      new ComponentShell(this._definition, {
        children: this._children,
        environment: this._environment,
        parameters: this._parameters,
        target: this._anchor,
      }),
    ];
  }
}
