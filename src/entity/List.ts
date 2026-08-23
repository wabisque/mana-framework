import type { Getter } from '#!';
import type { Environment } from '#engine';
import type { EntityOptions, ListItemEntry } from '#entity';
import Entity from '#entity/Entity';
import ListItem from '#entity/ListItem';
import { extractCode, extractIteration } from '#internal/code';
import { generateDocumentAspects, generateEnvironmentScopeArgs } from '#internal/document';
import { Effect } from '#reactivity';
import type { CodeExtract, ParseDirectiveParameter, ParseDocumentNode, ParseParameter } from '#rendering';

export default class List extends Entity {
  private readonly _effect: Effect;
  private readonly _environment: Environment;
  private readonly _identityParseParameters: ParseParameter[];
  private readonly _items: ListItem[];
  private readonly _iterableGetter: Getter<any>;
  private readonly _iteratorCode: CodeExtract;
  private readonly _parseNode: ParseDocumentNode;
  private readonly _tracker: Map<any, ListItem[]>;

  constructor(node: ParseDocumentNode, iterationParameter: ParseDirectiveParameter, options: Pick<EntityOptions, 'environment' | 'target'>) {
    if (iterationParameter.definition.control != 'ITERATION' || !iterationParameter.value || !node.parameters.includes(iterationParameter))
      throw new TypeError('Invalid iteration control parameter.');

    super(options);

    this._parseNode = {
      ...node,
      parameters: node.parameters.filter(other => other != iterationParameter),
    };
    this._identityParseParameters = node.parameters.filter(
      parameter => parameter.type == 'DIRECTIVE'
        && parameter.name == 'bind'
        && (!parameter.argument || parameter.argument == 'key')
        || parameter.type == 'PLAIN' && parameter.name == 'key'
    );
    this._environment = options.environment;
    this._iteratorCode = extractCode(iterationParameter.value.value, 0, /^in|of(?=[^A-Za-z\d_$])/);
    this._effect = new Effect(() => this._update(), true);
    this._items = [];
    this._tracker = new Map;
    this._isActive = false;
    this._isMounted = false;

    {
      const extract = extractIteration(iterationParameter.value);

      if (!extract)
        throw new Error('Invalid iteration expression.');

      this._iteratorCode = extract.iterator;
      this._iterableGetter = this._environment.getter(extract.iterable);
    }
  }

  activate(): void {
    if (!this.isMounted)
      throw new Error('Cannot activate unmounted list.');

    if (this.isActive)
      return;

    this._isActive = true;

    this._effect.activate();
  }

  deactivate(): void {
    if (!this.isMounted)
      throw new Error('Cannot deactivate unmounted list.');

    if (!this.isActive)
      return;

    this._effect.deactivate();

    for (const item of this._items)
      item.deactivate();

    this._isActive = false;
  }

  mount(): void {
    if (this.isMounted)
      throw new Error('Cannot mount already mounted list.');

    this._isMounted = true;
  }

  unmount(): void {
    if (!this.isMounted)
      throw new Error('Cannot unmount already unmounted list.');

    this.deactivate();

    for (const item of this._items)
      item.unmount();

    this._isMounted = false;
  }

  private _identify(entry: ListItemEntry): any {
    if (!this._identityParseParameters.length)
      return null;

    return generateDocumentAspects(
      this._identityParseParameters,
      this._environment.extend({
        code: this._iteratorCode,
        arguments: generateEnvironmentScopeArgs(entry.value, entry.key, entry.index),
      }),
    ).key ?? null;
  }

  private _update(): void {
    if (!this.isMounted)
      throw new Error('Cannot update unmounted list.');

    const iterable = this._iterableGetter();
    const entries: ListItemEntry[] = [];

    if (Array.isArray(iterable))
      entries.push(...iterable.map((value, key) => ({ value, key })));
    else if (iterable instanceof Set)
      entries.push(...iterable.values().map((value, key) => ({ value, key })));
    else if (iterable instanceof Map)
      entries.push(...iterable.entries().map(([key, value], index) => ({ value, key, index })))
    else if (typeof iterable == 'object' && iterable != null) {
      if (Symbol.iterator in iterable)
        entries.push(...Array.from(iterable).map((value, key) => ({ value, key })));
      else
        entries.push(...Object.entries(iterable).map(([key, value], index) => ({ value, key, index })));
    } else if (typeof iterable == 'number')
      entries.push(...Array.from({ length: iterable }, (_, key) => ({ value: key + 1, key })));
    else if (typeof iterable == 'string')
      entries.push(...iterable.split('').map((value, key) => ({ value, key })));
    else
      throw new TypeError('Cannot iterate over the given value.');

    for (const item of this._items)
      item.deactivate();

    const items: ListItem[] = [];

    for (const entry of entries) {
      const identity = this._identify(entry);
      let item = this._tracker.get(identity)?.shift();

      if (item)
        item.update(entry);
      else {
        item = new ListItem(this._parseNode, identity, entry, this._iteratorCode, {
          environment: this._environment,
          target: this._target,
        });

        item.mount();
      }

      items.push(item);
    }

    this._tracker.clear();

    while (this._items.length > 0) {
      if (!items.includes(this._items[0]))
        this._items[0].unmount();

      this._items.shift();
    }

    for (const item of items) {
      if (!this._tracker.has(item.identity))
        this._tracker.set(item.identity, []);

      item.activate();
      this._tracker.get(item.identity)!.push(item);
      this._items.push(item);
    }
  }
}
