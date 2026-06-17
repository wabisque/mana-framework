import { Lexer, ParseParameter, Parser } from '#compilation';
import { Environment } from '#core';
import { proxifyEntityContext } from '../helpers.ts';
import { AttributeModel } from '../types.ts';
import Document from './Document.ts';
import Element from './Element.ts';
import Fragment from './Fragment.ts';
import type { ComponentDefinition, Entity, EntityOptions } from './types.ts';

export default class Component extends Document {
  private readonly _definition: ComponentDefinition;
  private readonly _environment: Environment;
  private readonly _parameters: ParseParameter[];
  private _root: Entity | null;
  private readonly _target: ParentNode;

  constructor(definition: ComponentDefinition, options: EntityOptions) {
    super();

    this._definition = definition;
    this._environment = options.environment;
    this._parameters = options.parameters ?? [];
    this._target = options.target;

    this._root = null;
  }

  model(key: string, model: AttributeModel): void {
    throw new Error('Method not implemented.');
  }

  mount(): void {
    this.create();
    this._root!.mount();
  }

  unmount(): void {
    this._root?.unmount();
    this._root = null;
  }

  private create(): void {
    if (!this._root) {
      this.init();

      const context = proxifyEntityContext(this._definition.setup({
        attrs: this._attrs,
      }));
      let template: string;

      try {
        template = this._definition.template
          ? (document.querySelector(this._definition.template)?.innerHTML ?? this._definition.template)
          : '';
      } catch {
        template = this._definition.template ?? '';
      }

      const tokens = new Lexer(template).tokenize();
      const nodes = new Parser(tokens, this._environment).parse();

      const options: EntityOptions = {
        children: nodes,
        environment: new Environment(this._environment.app, {
          context,
          components: this._definition.components,
        }),
        target: this._target,
      };

      if (nodes.length == 1) {
        const node = nodes[0];

        switch (node.type) {
          case 'COMPONENT':
          case 'ELEMENT':
            options.parameters = node.parameters;
            options.children = node.children;

            this._root = node.type == 'COMPONENT'
              ? new Component(node.definition, options)
              : new Element(node.tag, options);
        }
      }

      this._root ??= new Fragment(options);
    }
  }

  private init(): void {
    if (this._booted)
      return;

    this._booted = true;
  }
}
