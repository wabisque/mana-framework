import type { Getter } from '#!';
import type { EntityOptions } from '#engine';
import Document from '#engine/Document';
import Entity from '#engine/Entity';
import type Environment from '#engine/Environment';
import { extractCode } from '#internal/code';
import { generateEnvironmentScopeArgs } from '#internal/document';
import { Effect } from '#reactivity';
import { Renderer, type CodeExtract, type ParseDirectiveParameter, type ParseDocumentNode } from '#rendering';

export default class List extends Entity {
  private _active: boolean;
  private readonly _code: string;
  private readonly _documents: Document[];
  private readonly _effect: Effect;
  private readonly _environment: Environment;
  private readonly _getter: Getter<any>;
  private _mounted: boolean;
  private readonly _node: ParseDocumentNode;

  get active(): boolean {
    return this.mounted && this._active;
  }

  get mounted(): boolean {
    return this._mounted;
  }

  constructor(node: ParseDocumentNode, parameter: ParseDirectiveParameter, options: Pick<EntityOptions, 'environment' | 'target'>) {
    if (parameter.definition.control != 'LOOP' || !parameter.value || !node.parameters.includes(parameter))
      throw new Error('Invalid loop control parameter.');

    super(options);

    this._node = {
      ...node,
      parameters: node.parameters.filter(other => other != parameter),
    };
    this._environment = options.environment;
    this._effect = new Effect(() => this._update(), true);
    this._documents = [];
    this._active = false;
    this._mounted = false;

    {
      const iteratorCode = extractCode(parameter.value.trim, 0, /^in|of(?=[^A-Za-z\d_$])/);
      const iterableCode = extractCode(parameter.value.trim, iteratorCode.end + (iteratorCode.cap?.length ?? 0));

      this._code = iteratorCode.value
        .trim()
        .replace(/^\(?/g, '([')
        .replace(/\)?$/g, '])');
      this._getter = this._environment.getter(iterableCode.value);
    }
  }

  activate(): void {
    if (!this.mounted)
      throw new Error('Cannot activate unmounted list.');

    if (this.active)
      return;

    this._active = true;

    this._effect.activate();
  }

  deactivate(): void {
    if (!this.mounted)
      throw new Error('Cannot deactivate unmounted list.');

    if (!this.active)
      return;

    this._effect.deactivate();

    for (const document of this._documents)
      document.deactivate();

    this._active = false;
  }

  mount(): void {
    if (this.mounted)
      throw new Error('Cannot mount already mounted list.');

    this._mounted = true;

    this.activate();
  }

  unmount(): void {
    if (!this.mounted)
      throw new Error('Cannot unmount already unmounted list.');

    this.deactivate();

    let document: Document | undefined;

    while (document = this._documents.shift())
      document.unmount();

    this._mounted = false;
  }

  private _update(): void {
    if (!this.mounted)
      throw new Error('Cannot update unmounted list.');

    const iterable = this._getter();

    if (!(iterable instanceof Array || iterable instanceof Map || iterable instanceof Set || iterable == null))
      throw new Error(`Cannot loop over ${typeof iterable}.`);

    const documents: Document[] = [];
    const keys = iterable
      ? (iterable instanceof Map ? iterable.keys()
        : (iterable instanceof Set ? iterable.values()
          : Object.keys(iterable))) : [];

    for (const key of keys) {
      const keyGetter = () => key;
      const valueGetter = () => iterable instanceof Map ? iterable.get(key)
        : (iterable instanceof Set ? key : iterable[key]);
      const document = new Renderer([this._node], {
        environment: this._environment.extend({
          data: {
            code: this._code,
            args: generateEnvironmentScopeArgs([valueGetter, keyGetter]),
          },
        }),
        target: this._target,
      }).execute()[0] as Document;
      const oldDocument = this._documents.find(other => other.key != null && other.key == document.key);

      if (!oldDocument)
        document.mount();

      documents.push(oldDocument ?? document)
    }

    let document: Document | undefined;

    while (document = this._documents.shift()) {
      if (!documents.includes(document))
        document.unmount();
    }

    while (document = documents.shift())
      this._documents.push(document);
  }
}
