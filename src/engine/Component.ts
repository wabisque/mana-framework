import type { ComponentDefinition, EntityOptions } from '#engine';
import Document from '#engine/Document';
import Element from '#engine/Element';
import Fragment from '#engine/Fragment';
import { normaliseComponentData } from '#internal/document';
import { Lexer, Parser, type ParseParameter } from '#rendering';

export default class Component extends Document {
  private readonly _definition: ComponentDefinition;
  private _root: Document | null;

  get active(): boolean {
    return !!this._root?.active;
  }

  get mounted(): boolean {
    return !!this._root?.mounted;
  }

  constructor(definition: ComponentDefinition, options: Pick<EntityOptions, 'environment' | 'parameters' | 'target'>) {
    super(options);

    this._definition = definition;
    this._root = null;
  }

  activate(): void {
    if (!this.mounted)
      throw new Error('Cannot activate unmounted component.');

    if (this.active)
      return;

    this._root!.activate();
  }

  deactivate(): void {
    if (!this.mounted)
      throw new Error('Cannot deactivate unmounted component.');

    if (!this.active)
      return;

    this._root!.deactivate();
  }

  mount(): void {
    if (this.mounted)
      throw new Error('Cannot mount already mounted component.');

    let template: string;

    try {
      template = this._definition.template
        ? (document.querySelector(this._definition.template)?.innerHTML ?? this._definition.template)
        : '';
    } catch {
      template = this._definition.template ?? '';
    }

    const tokens = new Lexer(template, this._environment).execute();
    const nodes = new Parser(tokens).execute();
    const options: EntityOptions = {
      children: nodes,
      environment: this._environment.extend({
        data: () => normaliseComponentData(this._definition.setup()),
      }),
      parameters: [],
      target: this._target,
    };

    if (nodes.length == 1 && (nodes[0].type == 'COMPONENT' || nodes[0].type == 'ELEMENT')) {
      options.children = nodes[0].children;
      options.parameters = nodes[0].parameters;

      this._root = nodes[0].type == 'COMPONENT'
        ? new Component(nodes[0].definition, options)
        : new Element(nodes[0].tag, options);
    }

    this._root ??= new Fragment(options)

    this._root.mount();

    console.log('[COMPONENT_TREE]:', this);
  }

  unmount(): void {
    if (!this.mounted)
      throw new Error('Cannot unmount already unmounted component.');

    this._root!.unmount();

    this._root = null;
  }
}
