import { Lexer, Parser } from '#compilation';
import { proxify } from '#util';
import Element from './Element.ts';
import Fragment from './Fragment.ts';
import type { ComponentDefinition, ComponentRegistry, Entity, EntityOptions, EntityProxiedContext } from './types.ts';

export default class Component implements Entity {
  private readonly context: EntityProxiedContext;
  private readonly definition: ComponentDefinition;
  private readonly registry: ComponentRegistry;
  private root: Entity | null;

  constructor(definition: ComponentDefinition, options: EntityOptions) {
    this.definition = definition;
    this.context = options.context;
    this.registry = options.registry;

    this.root = null;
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
      const context = proxify(this.definition.setup());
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
}
