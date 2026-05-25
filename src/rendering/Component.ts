import { ComponentMountOptions, ComponentOptions } from '#!';
import { toKebabCase } from '#util';
import Parser from './Parser.ts';
import Renderer from './Renderer.ts';

export default class Component<TContext extends Object = any> {
  private mounted: boolean;
  private nodes?: Node[];
  private readonly registry: Record<string, ComponentOptions>;
  private readonly setup: (props: { readonly [key: string]: any; }) => TContext;
  private readonly template: string | null;

  constructor(options: ComponentOptions<TContext>) {
    this.registry = {};
    this.setup = options.setup;
    this.template = options.template ?? null;

    this.mounted = false;

    for (const name in options.components)
      this.registry[toKebabCase(name)] = options.components[name];
  }

  mount(parent: ParentNode, options: ComponentMountOptions): void {
    this.create(parent, options);

    if (!this.mounted) {
      this.nodes!.forEach(node => parent.appendChild(node));

      this.mounted = true;
    }
  }

  private create(parent: ParentNode, options: ComponentMountOptions): void {
    if (!this.nodes) {
      let { props = {}, registry } = options;
      let source: Node[];

      if (this.template) {
        const template = document.createElement('template');

        template.innerHTML = this.template;
        source = [...template.content.childNodes];
      } else {
        source = [...parent.childNodes];
        parent.textContent = '';
      }

      this.nodes = new Renderer(
        new Parser(source).parse(),
        this.setup(props),
        this.registry,
        registry
      ).render();
    }
  }
}
