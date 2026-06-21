import { Lexer, LexToken, ParseNode, ParseParameter, Parser } from '#compile';
import { ComponentContext, ComponentDefinition, EntityOptions } from '#core';
import Element from '#core/Element';
import Entity from '#core/Entity';
import Environment from '#core/Environment';
import Fragment from '#core/Fragment';

export default class Component extends Entity {
  private readonly _definition: ComponentDefinition;
  private readonly _parameters: ParseParameter[];
  private readonly _environment: Environment;
  private _root: Entity | null;

  constructor(definition: ComponentDefinition, options: EntityOptions) {
    super(options);

    this._definition = definition;
    this._environment = options.environment;
    this._parameters = options.parameters ?? [];

    this._root = null;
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
    if (this._root)
      return;

    let template: string;

    try {
      template = this._definition.template
        ? (document.querySelector(this._definition.template)?.innerHTML ?? this._definition.template)
        : '';
    } catch {
      template = this._definition.template ?? '';
    }

    const context: ComponentContext = this._definition.setup();
    const environment: Environment = new Environment(this._environment.globals, {
      context,
      components: this._definition.components,
    });

    console.log('[TEMPLATE] =>', template);
    const tokens: LexToken[] = new Lexer(template).tokenize();
    console.log('[TOKENS] =>', tokens);
    const nodes: ParseNode[] = new Parser(tokens, environment).parse();
    console.log('[NODES] =>', nodes);

    const options: EntityOptions = {
      environment,
      children: nodes,
      target: this._target
    };

    if (nodes.length == 1) {
      const node: ParseNode = nodes[0];

      switch (node.type) {
        case 'DOCUMENT':
          options.parameters = node.parameters;
          options.children = node.children;

          this._root = node.definition
            ? new Component(node.definition, options)
            : new Element(node.tag, options);
      }
    }

    this._root ??= new Fragment(options);
  }
}
