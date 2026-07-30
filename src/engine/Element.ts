import type { EntityOptions } from '#engine';
import Document from '#engine/Document';
import ElementShell from '#engine/ElementShell';

export default class Element extends Document {
  protected _shells: ElementShell[];

  private readonly _tag: string;

  constructor(tag: string, options: EntityOptions) {
    super(options);

    this._tag = tag;

    this._shells = [
      new ElementShell(this._tag, {
        children: this._children,
        environment: this._environment,
        parameters: this._parameters,
        target: this._anchor,
      }),
    ];
  }
}
