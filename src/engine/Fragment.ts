import { EntityOptions } from '#!';
import Document from '#engine/Document';
import FragmentShell from '#engine/FragmentShell';

export default class Fragment extends Document {
  protected _shell: FragmentShell;

  constructor(options: EntityOptions) {
    super(options);

    this._shell = new FragmentShell({
      children: this._children,
      environment: this._environment,
      parameters: this._parameters,
      target: this._target,
    });
  }
}
