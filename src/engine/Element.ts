import type { EntityOptions } from '#engine';
import Document from '#engine/Document';
import ElementShell from '#engine/ElementShell';
import type Environment from '#engine/Environment';

export default class Element extends Document {
  private readonly _tag: string;

  constructor(tag: string, options: EntityOptions) {
    super(options);

    this._tag = tag;
  }

  protected _generate(environment: Environment): ElementShell {
    return new ElementShell(this._tag, {
      children: this._children,
      environment,
      parameters: this._parameters,
      target: this._anchor!,
    });
  }
}
