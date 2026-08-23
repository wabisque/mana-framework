import type { Environment } from '#engine';
import type { EntityOptions, ListItemEntry } from '#entity';
import type Document from '#entity/Document';
import Entity from '#entity/Entity';
import { generateEnvironmentScopeArgs } from '#internal/document';
import { Ref } from '#reactivity';
import { type CodeExtract, Renderer, type ParseDocumentNode } from '#rendering';

export default class ListItem extends Entity {
  readonly identity: any;

  private readonly _environment: Environment;
  private readonly _index: Ref<number | undefined>;
  private readonly _key: Ref<any>;
  private readonly _node: ParseDocumentNode;
  private readonly _root: Document;
  private readonly _value: Ref<any>;

  constructor(node: ParseDocumentNode, identity: any, entry: ListItemEntry, iteratorCode: CodeExtract, entityOptions: Pick<EntityOptions, 'environment' | 'target'>) {
    super(entityOptions);

    this._node = node;
    this.identity = identity;
    this._value = new Ref(entry.value);
    this._key = new Ref(entry.key);
    this._index = new Ref(entry.index);
    this._environment = entityOptions.environment.extend({
      code: iteratorCode,
      arguments: generateEnvironmentScopeArgs(this._value, this._key, this._index),
    });
    this._root = new Renderer([this._node], {
      environment: this._environment,
      target: this._target,
    }).execute()[0] as Document;
  }

  activate(): void {
    if (!this.isMounted)
      throw new Error('Cannot activate unmounted list item.');

    if (this.isActive)
      return;

    this._isActive = true;

    this._root.activate();
  }

  deactivate(): void {
    if (!this.isMounted)
      throw new Error('Cannot deactivate unmounted list item.');

    if (!this.isActive)
      return;

    this._root.deactivate();

    this._isActive = false;
  }

  mount(): void {
    if (this.isMounted)
      throw new Error('Cannot mount already mounted list item.');

    this._isMounted = true;

    this._root.mount();
  }

  unmount(): void {
    if (!this.isMounted)
      throw new Error('Cannot unmount already unmounted list item.');

    this.deactivate();
    this._root.unmount();

    this._isMounted = false;
  }

  update(entry: ListItemEntry): void {
    this._value.value = entry.value;
    this._key.value = entry.key;
    this._index.value = entry.index;
  }
}
