import type { ComponentDefinition, EntityOptions } from '#engine';
import Document from '#engine/Document';
import ComponentShell from '#engine/ComponentShell';
import Environment from '#engine/Environment';

export default class Component extends Document {
  private readonly _definition: ComponentDefinition;

  constructor(definition: ComponentDefinition, options: EntityOptions) {
    super(options);

    this._definition = definition;

    console.log('[COMPONENT_TREE]:', this);
  }

  protected _generate(environment: Environment): ComponentShell {
    return new ComponentShell(this._definition, {
      children: this._children,
      environment,
      parameters: this._parameters,
      target: this._anchor!,
    });
  }
}
