import type { ComponentDefinition, EntityOptions } from '#engine';
import Component from '#engine/Component';
import Element from '#engine/Element';
import type Entity from '#engine/Entity';
import Fragment from '#engine/Fragment';
import Shell from '#engine/Shell';
import { normaliseComponentData } from '#internal/document';
import { Lexer, Parser, Renderer } from '#rendering';

export default class ComponentShell extends Shell {
  private _root: Entity | null;
  private readonly _definition: ComponentDefinition;

  get activated(): boolean {
    return !!this._root?.mounted;
  }

  constructor(definition: ComponentDefinition, options: Pick<EntityOptions, 'children' | 'environment' | 'parameters' | 'target'>) {
    super(options);

    this._definition = definition;
    this._root = null;
  }

  activate(): void {
    if (this.activated)
      return;

    if (!this._root) {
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
        environment: this._environment.extend({ data: () => normaliseComponentData(this._definition.setup()) }),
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

      this._root ??= new Fragment(options);
      // this._entities.push(
      //   ...new Renderer(options.children, {
      //     environment: this._environment,
      //     target: this._target,
      //   }).execute(),
      // );
    }

    this._root.mount();
  }

  deactivate(): void {
    if (!this.activated)
      return;

    this._root!.unmount();
  }
}
