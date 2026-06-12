import { Lexer, ParseAttributeMap, Parser } from '#compilation';
import { proxifyEntityContext } from '#util';
import Attributer from './Attributer.ts';
import Element from './Element.ts';
import Fragment from './Fragment.ts';
import type { AttributeAttrProxiedContext, ComponentDefinition, ComponentRegistry, Entity, EntityOptions, EntityProxiedContext } from './types.ts';

export default class Component implements Entity {
  private readonly attributes: ParseAttributeMap;
  private readonly attrs: AttributeAttrProxiedContext;
  private readonly context: EntityProxiedContext;
  private readonly definition: ComponentDefinition;
  private readonly registry: ComponentRegistry;
  private root: Entity | null;

  constructor(definition: ComponentDefinition, options: EntityOptions) {
    this.definition = definition;
    this.attributes = options.attributes;
    this.context = options.context;
    this.registry = options.registry;

    this.root = null;

    const result = new Attributer({
      attributes: this.attributes,
      context: this.context,
    }).process();

    this.attrs = result.attrs;
  }

  mount(parent: ParentNode): void {
    this.create();
    this.root!.mount(parent);
  }

  unmount(): void {
    this.root?.unmount();
    this.root = null;
  }

  private create(): void {
    if (!this.root) {
      const context = this.setup();
      const tokens = new Lexer(this.definition.template ?? '').tokenize();
      const nodes = new Parser(tokens, {
        globalRegistry: this.registry,
        localRegistry: this.definition.components,
      }).parse();

      const options = {
        attributes: {},
        children: nodes,
        context,
        registry: this.registry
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

  private setup() {
    return proxifyEntityContext(this.definition.setup({
      attrs: this.attrs,
    }));
  }
}
