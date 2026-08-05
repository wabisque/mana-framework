import { EntityOptions } from '#engine';
import Document from '#engine/Document';
import Environment from '#engine/Environment';
import FragmentShell from '#engine/FragmentShell';

export default class Fragment extends Document {
  constructor(options: EntityOptions) {
    super(options);
  }

  protected _generate(environment: Environment): FragmentShell {
    return new FragmentShell({
      children: this._children,
      environment,
      parameters: this._parameters,
      target: this._anchor!,
    });
  }
}
