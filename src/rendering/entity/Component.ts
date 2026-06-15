import { Lexer, ParseAttributeMap, Parser } from '#compilation';
import { Environment } from '#core';
import { proxifyEntityContext } from '../helpers.ts';
import { AttributeModel } from '../types.ts';
import Document from './Document.ts';
import Element from './Element.ts';
import Fragment from './Fragment.ts';
import type { ComponentDefinition, Entity, EntityOptions } from './types.ts';

export default class Component extends Document {
  private readonly attributes: ParseAttributeMap;
  private readonly definition: ComponentDefinition;
  private readonly environment: Environment;
  private root: Entity | null;
  private readonly target: ParentNode;

  constructor(definition: ComponentDefinition, options: EntityOptions) {
    super();

    this.definition = definition;
    this.attributes = options.attributes;
    this.environment = options.environment;
    this.target = options.target;

    this.root = null;
  }

  model(key: string, model: AttributeModel): void {
    throw new Error('Method not implemented.');
  }

  mount(): void {
    this.create();
    this.root!.mount();
  }

  unmount(): void {
    this.root?.unmount();
    this.root = null;
  }

  private create(): void {
    if (!this.root) {
      this.init();

      const context = proxifyEntityContext(this.definition.setup({
        attrs: this.attrs,
      }));
      let template: string;

      try {
        template = this.definition.template
          ? (document.querySelector(this.definition.template)?.innerHTML ?? this.definition.template)
          : '';
      } catch {
        template = this.definition.template ?? '';
      }

      const tokens = new Lexer(template).tokenize();
      const nodes = new Parser(tokens, this.environment).parse();

      const options = {
        attributes: {},
        children: nodes,
        environment: new Environment(this.environment.app, {
          context,
          components: this.definition.components,
        }),
        target: this.target,
      } satisfies EntityOptions;

      if (nodes.length == 1) {
        const node = nodes[0];

        switch (node.type) {
          case 'COMPONENT':
          case 'ELEMENT':
            options.attributes = node.attributes;
            options.children = node.children;

            this.root = node.type == 'COMPONENT'
              ? new Component(node.definition, options)
              : new Element(node.tag, options);
        }
      }

      this.root ??= new Fragment(options);
    }
  }

  private init(): void {
    if (this.initialized)
      return;

    for (const key in this.attributes)
      this.environment.resolveAttribute(this, key, this.attributes[key]);

    this.initialized = true;
  }
}
